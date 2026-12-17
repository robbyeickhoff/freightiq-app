set local lock_timeout = '1s';
set local statement_timeout = '5s';
do $guard$
begin
  if (select md5(prosrc) from pg_proc where oid='public.search_mfi_stops(text,double precision,double precision,double precision,integer)'::regprocedure) is distinct from '97c3c35f21d4cdaf40c559f8e2a20daa' then
    raise exception 'Unexpected existing search version';
  end if;
end;
$guard$;
-- Search only. Preserve caller visibility, local radius, result cap and existing indexes.
-- Use the indexed trigram condition before checking a bounded, letters-only name.
create or replace function public.search_mfi_stops(
  p_search_text text,
  p_center_lat double precision,
  p_center_lng double precision,
  p_radius_meters double precision,
  p_result_limit integer
)
returns table (
  id text,
  name text,
  address text,
  lat double precision,
  lng double precision,
  distance_meters double precision,
  match_tier integer,
  text_score double precision,
  relevance_score double precision
)
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_query text;
  v_letters text;
  v_address_query text;
  v_address_pattern text;
  v_escaped_query text;
  v_contains_pattern text;
  v_prefix_pattern text;
  v_word_anchors text[];
  v_word_patterns text[];
  v_query_length integer;
  v_house_number_query boolean;
  v_radius double precision;
  v_limit integer;
  v_center extensions.geography(point, 4326);
begin
  v_query := private.normalize_stop_name_v2(p_search_text);

  v_address_query := private.normalize_stop_address_v1(p_search_text);
  v_address_pattern := '%' || v_address_query || '%';

  if v_query ~ '^[a-z]+( [a-z]+)*$' then
    v_letters := pg_catalog.replace(v_query, ' ', '');
  end if;
  v_query_length := pg_catalog.char_length(v_query);
  v_house_number_query := v_query ~ '^[0-9]{3,}$';

  if v_query_length < 2 then
    raise exception using
      errcode = '22023',
      message = 'Search text must contain at least two characters.';
  end if;

  if p_center_lat is null or not (p_center_lat between -90::double precision and 90::double precision) then
    raise exception using
      errcode = '22023',
      message = 'Search latitude must be between -90 and 90.';
  end if;

  if p_center_lng is null or not (p_center_lng between -180::double precision and 180::double precision) then
    raise exception using
      errcode = '22023',
      message = 'Search longitude must be between -180 and 180.';
  end if;

  v_radius := least(
    greatest(coalesce(p_radius_meters, 50000::double precision), 1000::double precision),
    250000::double precision
  );
  v_limit := least(greatest(coalesce(p_result_limit, 10), 1), 20);

  v_escaped_query := pg_catalog.replace(
    pg_catalog.replace(
      pg_catalog.replace(v_query, E'\\', E'\\\\'),
      '%',
      E'\\%'
    ),
    '_',
    E'\\_'
  );
  v_contains_pattern := '%' || v_escaped_query || '%';
  v_prefix_pattern := v_escaped_query || '%';
  -- Only expand multi-word names with enough letters for indexed lookup.
  -- Filter by the two longest terms using the name index, then require
  -- every prefix at a word boundary in any order. Normalization already removes LIKE wildcards.
  if v_query ~ '^[[:alpha:]]{3,}( [[:alpha:]]{3,}){1,5}$' then
    select
      pg_catalog.array_agg('%' || term || '%' order by pg_catalog.length(term) desc, term),
      pg_catalog.array_agg('% ' || term || '%')
    into v_word_anchors, v_word_patterns
    from (
      select distinct term
      from pg_catalog.unnest(pg_catalog.string_to_array(v_query, ' ')) as words(term)
    ) terms
    having count(*) >= 2;
  end if;

  v_center := extensions.st_setsrid(
    extensions.st_makepoint(p_center_lng, p_center_lat),
    4326
  )::extensions.geography;

  return query
  with normalized_stops as not materialized (
    select
      s.*,
      private.normalize_stop_name_v2(s.name) as normalized_name,
      private.normalize_stop_address_v1(s.address) as normalized_address
    from public.mfi_stops as s
    -- Hidden matches must not use up slots before the guarded reader's limit.
    where s.moderation_status = 'visible'
  ),
  local_candidate_ids as (
    select s.id
    from normalized_stops as s
    where not v_house_number_query
      and extensions.st_dwithin(s.search_location, v_center, v_radius)
      and (
        (
          v_query_length = 2
          and s.normalized_name like v_prefix_pattern escape E'\\'
        )
        or (
          v_query_length >= 3
          and (
            s.normalized_name like v_contains_pattern escape E'\\'
            or s.normalized_address like v_address_pattern escape E'\\'
            or s.normalized_name operator(extensions.%) v_query
            or v_query operator(extensions.<%) s.normalized_name
            or v_address_query operator(extensions.<%) s.normalized_address
          )
        )
      )
  ),
  strong_distant_candidate_ids as (
    select s.id
    from normalized_stops as s
    where not v_house_number_query
      and (
        (v_query ~ '^[[:alpha:]]{3}$' and s.normalized_name like v_prefix_pattern escape E'\\')
        or (v_query_length >= 4 and s.normalized_name like v_contains_pattern escape E'\\')
        or (
          v_word_anchors is not null
          and s.normalized_name like v_word_anchors[1]
          and s.normalized_name like v_word_anchors[2]
          and (' ' || s.normalized_name) like all (v_word_patterns)
        )
        or (v_query_length >= 6 and s.normalized_address like v_address_pattern escape E'\\')
      )
  ),
  -- Require a complete compact prefix or a single edit of the full name.
  -- This is not a global fuzzy lookup for a short partial business name.
  name_hits as (
    select s.id, pg_catalog.replace(s.normalized_name, ' ', '') as letters
    from normalized_stops s
    where pg_catalog.length(v_letters) between 4 and 80
      and s.normalized_name ~ '^[a-z ]+$'
      and (s.normalized_name operator(extensions.%) v_query
        or s.normalized_name like pg_catalog.left(v_letters, 3) || '%')
  ),
  name_matches as materialized (
    select h.id,
      case when h.letters = v_letters then 3
        when pg_catalog.length(v_letters) < 8 then 0
        when h.letters like v_letters || '%' then 2
        when pg_catalog.abs(pg_catalog.length(v_letters)-pg_catalog.length(h.letters)) <= 1
          and exists (
            select 1 from pg_catalog.generate_series(1,pg_catalog.length(v_letters)+1) as pos(i)
            where pg_catalog.left(v_letters,i-1) = pg_catalog.left(h.letters,i-1)
            and (pg_catalog.substr(v_letters,i+1) = pg_catalog.substr(h.letters,i+1)
              or pg_catalog.substr(v_letters,i) = pg_catalog.substr(h.letters,i+1)
              or pg_catalog.substr(v_letters,i+1) = pg_catalog.substr(h.letters,i)
              or (pg_catalog.substr(v_letters,i,2) = pg_catalog.reverse(pg_catalog.substr(h.letters,i,2))
                and pg_catalog.substr(v_letters,i+2) = pg_catalog.substr(h.letters,i+2)))
          ) then 1 else 0 end as strength
    from name_hits h
  ),
  house_number_candidate_ids as (
    select s.id
    from normalized_stops as s
    where v_house_number_query
      and s.normalized_address like v_prefix_pattern escape E'\\'
  ),
  candidate_ids as (
    select local_ids.id
    from local_candidate_ids as local_ids
    union
    select distant_ids.id
    from strong_distant_candidate_ids as distant_ids
    union
    select n.id from name_matches n where n.strength > 0
    union all
    select house_number_ids.id
    from house_number_candidate_ids as house_number_ids
  ),
  candidates as (
    select
      s.id as stop_id,
      n.strength,
      s.name as stop_name,
      s.address as stop_address,
      s.lat as stop_lat,
      s.lng as stop_lng,
      extensions.st_distance(s.search_location, v_center) as stop_distance_meters,
      s.normalized_name,
      s.normalized_address,
      (' ' || s.normalized_name) like all (v_word_patterns) as all_name_words,
      greatest(extensions.similarity(s.normalized_name, v_query), extensions.word_similarity(v_query, s.normalized_name))::double precision as name_similarity,
      greatest(extensions.similarity(s.normalized_address, v_address_query), extensions.word_similarity(v_address_query, s.normalized_address))::double precision as address_similarity
    from candidate_ids as ids
    join normalized_stops as s on s.id = ids.id
    left join name_matches n on n.id = s.id
  ),
  scored as (
    select
      c.*,
      case
        when v_house_number_query then
          case when pg_catalog.split_part(c.normalized_address, ' ', 1) = v_query then 5 else 4 end
        when c.normalized_name = v_query then 5
        when c.strength >= 2 or c.normalized_name like v_prefix_pattern escape E'\\' then 4
        when c.strength = 1 then 3
        when c.normalized_name like v_contains_pattern escape E'\\'
          or c.all_name_words or c.name_similarity >= 0.55::double precision then 3
        when c.normalized_address like v_address_pattern escape E'\\'
          or c.address_similarity >= 0.40::double precision then 2
        else 1
      end as stop_match_tier,
      case
        when v_house_number_query then 1::double precision
        when c.normalized_name = v_query then 1::double precision
        when c.normalized_name like v_prefix_pattern escape E'\\'
          then greatest(0.90::double precision, c.name_similarity)
        when c.normalized_name like v_contains_pattern escape E'\\' or c.all_name_words
          then greatest(0.70::double precision, c.name_similarity)
        when c.name_similarity >= 0.55::double precision then c.name_similarity
        when c.normalized_address like v_address_pattern escape E'\\'
          or c.address_similarity >= 0.40::double precision then c.address_similarity
        else c.name_similarity
      end as stop_text_score
    from candidates as c
  ),
  ranked as (
    select
      s.*,
      (
        s.stop_match_tier::double precision * 100::double precision
        + s.stop_text_score * 10::double precision
        + (1::double precision - least(s.stop_distance_meters / v_radius, 1::double precision))
        -- Exceed the 10 text + 1 proximity points available to a partial
        -- fuzzy match, while keeping exact names and full prefixes ahead.
        + case when s.strength = 3 then 15 when s.strength = 1 then 12 else 0 end
        + case when s.stop_match_tier = 3 and s.all_name_words then 12::double precision
          else 0::double precision end
        + case when v_query ~ '^[[:alpha:]]{3}$' and s.stop_match_tier = 4
            and s.stop_distance_meters <= v_radius then 12::double precision
          else 0::double precision
          end
      ) as stop_relevance_score
    from scored as s
  )
  select
    r.stop_id,
    r.stop_name,
    r.stop_address,
    r.stop_lat,
    r.stop_lng,
    r.stop_distance_meters,
    r.stop_match_tier,
    r.stop_text_score,
    r.stop_relevance_score
  from ranked as r
  order by
    r.stop_relevance_score desc,
    r.stop_distance_meters asc,
    r.stop_id asc
  limit v_limit;
end;
$function$;
