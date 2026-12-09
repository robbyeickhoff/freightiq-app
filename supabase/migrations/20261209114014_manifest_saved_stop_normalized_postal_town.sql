-- Bounded manifest address lookup, called only by the authenticated owner intake function.
create or replace function public.lookup_manifest_saved_stops(
  p_street text, p_city text, p_state text, p_postal text
)
returns table (
  id text, name text, address text, lat double precision, lng double precision,
  city text, state_code text, country_code text
)
language sql stable security invoker set search_path = ''
as $function$
  with ordinals(word, number) as (
    values ('first','1st'), ('second','2nd'), ('third','3rd'), ('fourth','4th'),
      ('fifth','5th'), ('sixth','6th'), ('seventh','7th'), ('eighth','8th'),
      ('ninth','9th'), ('tenth','10th'), ('eleventh','11th'), ('twelfth','12th'),
      ('thirteenth','13th'), ('fourteenth','14th'), ('fifteenth','15th'),
      ('sixteenth','16th'), ('seventeenth','17th'), ('eighteenth','18th'),
      ('nineteenth','19th'), ('twentieth','20th')
  ), input as (
    select private.normalize_stop_address_v1(p_street) as street,
           private.normalize_stop_address_v1(p_city) as city_key,
           private.normalize_stop_address_v1(p_state) as state_key,
           case when p_postal ~ '^[0-9]{5}-[0-9]{4}$' then left(p_postal, 5)
                else private.normalize_stop_address_v1(p_postal) end as postal_key
  ), query as (
    select input.*,
           substring(street from '^[0-9]+[a-z]? (?:n |s |e |w |ne |nw |se |sw )?[a-z0-9/]+') as street_prefix
    from input
  ), prefixes as (
    select q.*, alternatives.prefix
    from query q
    left join ordinals o on substring(q.street_prefix from '[^ ]+$') in (o.word, o.number)
    cross join lateral (
      select q.street_prefix as prefix
      union
      select regexp_replace(q.street_prefix, '[^ ]+$',
        case when substring(q.street_prefix from '[^ ]+$') = o.word then o.number else o.word end)
      where o.word is not null
    ) alternatives
  ), candidates as (
    select s.id::text, s.name, s.address, s.lat, s.lng, s.city, s.state_code, s.country_code,
      bool_or(a.address_key = q.prefix || substring(q.street from length(q.street_prefix) + 1)
        or a.address_key like q.prefix || substring(q.street from length(q.street_prefix) + 1) || ' %') as exact_street,
      max(extensions.word_similarity(q.street, a.address_key)) as similarity
    from prefixes q
    join public.mfi_stops s on private.normalize_stop_address_v1(s.address) like q.prefix || '%'
      or q.street operator(extensions.<%) private.normalize_stop_address_v1(s.address)
    cross join lateral (select private.normalize_stop_address_v1(s.address) as address_key) a
    where s.moderation_status = 'visible'
      and length(q.prefix) >= 5
      and q.city_key <> '' and q.state_key <> ''
      and (a.address_key = q.prefix or a.address_key like q.prefix || ' %'
        or (q.street operator(extensions.<%) a.address_key
          and split_part(a.address_key, ' ', 1) = split_part(q.street, ' ', 1)))
      and (private.normalize_stop_address_v1(s.state_code) = q.state_key
        or (' ' || a.address_key || ' ') like '% ' || q.state_key || ' %')
      and (private.normalize_stop_address_v1(s.city) = q.city_key
        or (' ' || a.address_key || ' ') like '% ' || q.city_key || ' %'
        or (q.postal_key <> '' and (' ' || a.address_key || ' ') like '% ' || q.postal_key || ' %')
        -- Mountain Village street-only stops can have Telluride as their postal town.
        or (q.state_key = 'co' and q.postal_key = '81435'
          and q.city_key = 'telluride'
          and private.normalize_stop_address_v1(s.city) = private.normalize_stop_address_v1('Mountain Village')))
    group by s.id
  )
  select id, name, address, lat, lng, city, state_code, country_code
  from candidates
  order by exact_street desc, similarity desc, id
  limit 20
$function$;

revoke all on function public.lookup_manifest_saved_stops(text, text, text, text) from public, anon, authenticated;
grant execute on function public.lookup_manifest_saved_stops(text, text, text, text) to service_role;
