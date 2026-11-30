-- Same vocabulary as utils/address-terms.ts; parity regression covers every form.
-- Keys only: no stored stop names, addresses, coordinates or Intel are rewritten.
create or replace function private.normalize_stop_address_v1(value text)
returns text language sql immutable parallel safe set search_path = '' as $normalize$
  select coalesce(pg_catalog.string_agg(coalesce(terms.canonical, words.word), ' ' order by words.position), '')
  from pg_catalog.regexp_split_to_table(pg_catalog.btrim(pg_catalog.regexp_replace(
    pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(
      pg_catalog.lower(coalesce(value,'')), '¼',' 1/4'), '½',' 1/2'), '¾',' 3/4'), '⁄','/'), '#',' unit '),
    '[^a-z0-9/]+', ' ', 'g')), '\s+') with ordinality as words(word,position)
  left join (values
    ('alley','aly'),
    ('annex','anx'),
    ('arcade','arc'),
    ('avenue','ave'),
    ('bayou','byu'),
    ('beach','bch'),
    ('bend','bnd'),
    ('bluff','blf'),
    ('bluffs','blfs'),
    ('bottom','btm'),
    ('boulevard','blvd'),
    ('branch','br'),
    ('bridge','brg'),
    ('brook','brk'),
    ('brooks','brks'),
    ('burg','bg'),
    ('burgs','bgs'),
    ('bypass','byp'),
    ('camp','cp'),
    ('canyon','cyn'),
    ('cape','cpe'),
    ('causeway','cswy'),
    ('center','ctr'),
    ('centers','ctrs'),
    ('circle','cir'),
    ('circles','cirs'),
    ('cliff','clf'),
    ('cliffs','clfs'),
    ('club','clb'),
    ('common','cmn'),
    ('commons','cmns'),
    ('corner','cor'),
    ('corners','cors'),
    ('course','crse'),
    ('court','ct'),
    ('courts','cts'),
    ('cove','cv'),
    ('coves','cvs'),
    ('creek','crk'),
    ('crescent','cres'),
    ('crest','crst'),
    ('crossing','xing'),
    ('crossroad','xrd'),
    ('crossroads','xrds'),
    ('curve','curv'),
    ('dale','dl'),
    ('dam','dm'),
    ('divide','dv'),
    ('drive','dr'),
    ('drives','drs'),
    ('estate','est'),
    ('estates','ests'),
    ('expressway','expy'),
    ('extension','ext'),
    ('extensions','exts'),
    ('falls','fls'),
    ('ferry','fry'),
    ('field','fld'),
    ('fields','flds'),
    ('flat','flt'),
    ('flats','flts'),
    ('ford','frd'),
    ('fords','frds'),
    ('forest','frst'),
    ('forge','frg'),
    ('forges','frgs'),
    ('fork','frk'),
    ('forks','frks'),
    ('fort','ft'),
    ('freeway','fwy'),
    ('garden','gdn'),
    ('gardens','gdns'),
    ('gateway','gtwy'),
    ('glen','gln'),
    ('glens','glns'),
    ('green','grn'),
    ('greens','grns'),
    ('grove','grv'),
    ('groves','grvs'),
    ('harbor','hbr'),
    ('harbors','hbrs'),
    ('haven','hvn'),
    ('heights','hts'),
    ('highway','hwy'),
    ('hill','hl'),
    ('hills','hls'),
    ('hollow','holw'),
    ('inlet','inlt'),
    ('island','is'),
    ('islands','iss'),
    ('junction','jct'),
    ('junctions','jcts'),
    ('key','ky'),
    ('keys','kys'),
    ('knoll','knl'),
    ('knolls','knls'),
    ('lake','lk'),
    ('lakes','lks'),
    ('landing','lndg'),
    ('lane','ln'),
    ('light','lgt'),
    ('lights','lgts'),
    ('loaf','lf'),
    ('lock','lck'),
    ('locks','lcks'),
    ('lodge','ldg'),
    ('manor','mnr'),
    ('manors','mnrs'),
    ('meadow','mdw'),
    ('meadows','mdws'),
    ('mill','ml'),
    ('mills','mls'),
    ('mission','msn'),
    ('motorway','mtwy'),
    ('mount','mt'),
    ('mountain','mtn'),
    ('mountains','mtns'),
    ('neck','nck'),
    ('orchard','orch'),
    ('overpass','opas'),
    ('parkway','pkwy'),
    ('passage','psge'),
    ('pine','pne'),
    ('pines','pnes'),
    ('place','pl'),
    ('plain','pln'),
    ('plains','plns'),
    ('plaza','plz'),
    ('point','pt'),
    ('points','pts'),
    ('port','prt'),
    ('ports','prts'),
    ('prairie','pr'),
    ('radial','radl'),
    ('ranch','rnch'),
    ('rapid','rpd'),
    ('rapids','rpds'),
    ('rest','rst'),
    ('ridge','rdg'),
    ('ridges','rdgs'),
    ('river','riv'),
    ('road','rd'),
    ('roads','rds'),
    ('route','rte'),
    ('shoal','shl'),
    ('shoals','shls'),
    ('shore','shr'),
    ('shores','shrs'),
    ('skyway','skwy'),
    ('spring','spg'),
    ('springs','spgs'),
    ('square','sq'),
    ('squares','sqs'),
    ('station','sta'),
    ('stravenue','stra'),
    ('stream','strm'),
    ('street','st'),
    ('streets','sts'),
    ('summit','smt'),
    ('terrace','ter'),
    ('throughway','trwy'),
    ('trace','trce'),
    ('track','trak'),
    ('trafficway','trfy'),
    ('trail','trl'),
    ('trailer','trlr'),
    ('tunnel','tunl'),
    ('turnpike','tpke'),
    ('underpass','upas'),
    ('union','un'),
    ('unions','uns'),
    ('valley','vly'),
    ('valleys','vlys'),
    ('viaduct','via'),
    ('view','vw'),
    ('views','vws'),
    ('village','vlg'),
    ('villages','vlgs'),
    ('ville','vl'),
    ('vista','vis'),
    ('well','wl'),
    ('wells','wls'),
    ('av','ave'),
    ('aven','ave'),
    ('avn','ave'),
    ('blv','blvd'),
    ('boul','blvd'),
    ('centre','ctr'),
    ('crcl','cir'),
    ('drv','dr'),
    ('exp','expy'),
    ('express','expy'),
    ('frwy','fwy'),
    ('hiway','hwy'),
    ('highwy','hwy'),
    ('pky','pkwy'),
    ('parkways','pkwy'),
    ('sqr','sq'),
    ('str','st'),
    ('strt','st'),
    ('terr','ter'),
    ('trails','trl'),
    ('tr','trl'),
    ('tpk','tpke'),
    ('turnpk','tpke'),
    ('north','n'),
    ('south','s'),
    ('east','e'),
    ('west','w'),
    ('northeast','ne'),
    ('northwest','nw'),
    ('southeast','se'),
    ('southwest','sw'),
    ('suite','unit'),
    ('ste','unit'),
    ('apartment','unit'),
    ('apt','unit')
  ) as terms(alias,canonical) on terms.alias=words.word;
$normalize$;
revoke all on function private.normalize_stop_address_v1(text) from public, anon, authenticated;
grant execute on function private.normalize_stop_address_v1(text) to service_role;

create index if not exists mfi_stops_canonical_address_trgm_idx on public.mfi_stops
using gin (private.normalize_stop_address_v1(address) extensions.gin_trgm_ops);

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
  v_address_query text;
  v_address_pattern text;
  v_escaped_query text;
  v_contains_pattern text;
  v_prefix_pattern text;
  v_query_length integer;
  v_house_number_query boolean;
  v_radius double precision;
  v_limit integer;
  v_center extensions.geography(point, 4326);
begin
  v_query := pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(
        pg_catalog.lower(coalesce(p_search_text, '')),
        '[^[:alnum:]]+',
        ' ',
        'g'
      ),
      '\s+',
      ' ',
      'g'
    )
  );

  v_address_query := private.normalize_stop_address_v1(p_search_text);
  v_address_pattern := '%' || v_address_query || '%';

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
  v_center := extensions.st_setsrid(
    extensions.st_makepoint(p_center_lng, p_center_lat),
    4326
  )::extensions.geography;

  return query
  with normalized_stops as not materialized (
    select
      s.*,
      pg_catalog.btrim(
        pg_catalog.regexp_replace(
          pg_catalog.regexp_replace(pg_catalog.lower(s.name), '[^[:alnum:]]+', ' ', 'g'),
          '\s+',
          ' ',
          'g'
        )
      ) as normalized_name,
      private.normalize_stop_address_v1(s.address) as normalized_address
    from public.mfi_stops as s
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
        (v_query_length >= 4 and s.normalized_name like v_contains_pattern escape E'\\')
        or (v_query_length >= 6 and s.normalized_address like v_address_pattern escape E'\\')
      )
  ),
  house_number_candidate_ids as (
    select s.id
    from normalized_stops as s
    where v_house_number_query
      and s.moderation_status = 'visible'
      and s.normalized_address like v_prefix_pattern escape E'\\'
  ),
  candidate_ids as (
    select local_ids.id
    from local_candidate_ids as local_ids
    union
    select distant_ids.id
    from strong_distant_candidate_ids as distant_ids
    union all
    select house_number_ids.id
    from house_number_candidate_ids as house_number_ids
  ),
  candidates as (
    select
      s.id as stop_id,
      s.name as stop_name,
      s.address as stop_address,
      s.lat as stop_lat,
      s.lng as stop_lng,
      extensions.st_distance(s.search_location, v_center) as stop_distance_meters,
      s.normalized_name,
      s.normalized_address,
      greatest(extensions.similarity(s.normalized_name, v_query), extensions.word_similarity(v_query, s.normalized_name))::double precision as name_similarity,
      greatest(extensions.similarity(s.normalized_address, v_address_query), extensions.word_similarity(v_address_query, s.normalized_address))::double precision as address_similarity
    from candidate_ids as ids
    join normalized_stops as s on s.id = ids.id
  ),
  scored as (
    select
      c.*,
      case
        when v_house_number_query then
          case when pg_catalog.split_part(c.normalized_address, ' ', 1) = v_query then 5 else 4 end
        when c.normalized_name = v_query then 5
        when c.normalized_name like v_prefix_pattern escape E'\\' then 4
        when c.normalized_name like v_contains_pattern escape E'\\'
          or c.name_similarity >= 0.55::double precision then 3
        when c.normalized_address like v_address_pattern escape E'\\'
          or c.address_similarity >= 0.40::double precision then 2
        else 1
      end as stop_match_tier,
      case
        when v_house_number_query then 1::double precision
        when c.normalized_name = v_query then 1::double precision
        when c.normalized_name like v_prefix_pattern escape E'\\'
          then greatest(0.90::double precision, c.name_similarity)
        when c.normalized_name like v_contains_pattern escape E'\\'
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
