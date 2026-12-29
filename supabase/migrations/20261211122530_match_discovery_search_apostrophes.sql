-- Ignore apostrophes in city and contributor searches while preserving stored names.

create or replace function public.search_freightiq_cities(
  p_search_text text,
  p_result_limit integer default 10
)
returns table (
  city text,
  state_code text,
  country_code text,
  stop_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_query text;
  v_escaped_query text;
  v_prefix_pattern text;
  v_limit integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;

  v_query := lower(regexp_replace(btrim(translate(coalesce(p_search_text, ''), chr(39) || '‘’', '')), '\s+', ' ', 'g'));
  if char_length(v_query) < 3 then
    raise exception using errcode = '22023',
      message = 'Search text must contain at least three characters.';
  end if;

  v_limit := least(greatest(coalesce(p_result_limit, 10), 1), 20);
  v_escaped_query := replace(replace(replace(v_query, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_');
  v_prefix_pattern := v_escaped_query || '%';

  return query
  with discovery_localities as (
    select s.id as stop_id, s.city, s.state_code, s.country_code
    from public.mfi_stops s
    where s.moderation_status = 'visible' and s.city is not null
    union all
    select s.id, 'Telluride'::text, s.state_code, s.country_code
    from public.mfi_stops s
    where s.moderation_status = 'visible'
      and lower(s.city) = 'mountain village'
      and s.state_code = 'CO'
      and s.country_code = 'US'
  ), grouped as (
    select d.city, d.state_code, d.country_code, count(distinct d.stop_id) as stop_count
    from discovery_localities d
    group by d.city, d.state_code, d.country_code
  ), scored as (
    select g.*,
      case
        when search_name.value = v_query then 3
        when search_name.value like v_prefix_pattern escape E'\\' then 2
        when extensions.similarity(search_name.value, v_query) >= 0.45 then 1
        else 0
      end as match_tier,
      extensions.similarity(search_name.value, v_query) as text_score
    from grouped g
    cross join lateral (values (lower(translate(g.city, chr(39) || '‘’', '')))) as search_name(value)
  )
  select s.city, s.state_code, s.country_code, s.stop_count
  from scored s
  where s.match_tier > 0
  order by s.match_tier desc, s.text_score desc, lower(s.city), s.state_code, s.country_code
  limit v_limit;
end;
$$;

create or replace function public.search_freightiq_drivers(
  p_search_text text,
  p_result_limit integer default 10
)
returns table (
  contributor_id uuid,
  username text,
  stop_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_query text;
  v_escaped_query text;
  v_prefix_pattern text;
  v_limit integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required.';
  end if;

  v_query := lower(regexp_replace(btrim(translate(coalesce(p_search_text, ''), chr(39) || '‘’', '')), '\s+', ' ', 'g'));
  if char_length(v_query) < 3 then
    raise exception using errcode = '22023',
      message = 'Search text must contain at least three characters.';
  end if;

  v_limit := least(greatest(coalesce(p_result_limit, 10), 1), 20);
  v_escaped_query := replace(replace(replace(v_query, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_');
  v_prefix_pattern := v_escaped_query || '%';

  return query
  with attributable as (
    select s.user_id as contributor_id, s.id as stop_id
    from public.mfi_stops s
    where s.moderation_status = 'visible' and s.user_id is not null
    union
    select r.user_id, r.stop_id
    from public.mfi_reports r
    join public.mfi_stops s on s.id = r.stop_id and s.moderation_status = 'visible'
    where r.moderation_status = 'visible'
  ), grouped as (
    select a.contributor_id, count(distinct a.stop_id) as stop_count
    from attributable a
    group by a.contributor_id
  ), candidates as (
    select p.id, p.username, g.stop_count,
      case
        when search_name.value = v_query then 3
        when search_name.value like v_prefix_pattern escape E'\\' then 2
        when extensions.similarity(search_name.value, v_query) >= 0.45 then 1
        else 0
      end as match_tier,
      extensions.similarity(search_name.value, v_query) as text_score
    from public.profiles p
    join grouped g on g.contributor_id = p.id
    cross join lateral (values (lower(translate(btrim(p.username), chr(39) || '‘’', '')))) as search_name(value)
    where not private.is_contributor_restricted(p.id)
      and not exists (
        select 1 from public.blocked_contributors b
        where b.blocking_user_id = (select auth.uid()) and b.blocked_user_id = p.id
      )
  )
  select c.id, c.username, c.stop_count
  from candidates c
  where c.match_tier > 0
  order by c.match_tier desc, c.text_score desc, lower(c.username), c.id
  limit v_limit;
end;
$$;
