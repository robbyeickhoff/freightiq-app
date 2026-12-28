-- Owner report. Choose a calendar month in Denver and set dev=true for development builds.
-- Counts are observations only, including testers. No driver or delivery details are returned.
with settings as (
  select date_trunc('month', now() at time zone 'America/Denver')::date as month_start,
    false as dev
), drivers as (
  select user_id,
    count(*) filter (where feature = 'manifest') as imports,
    count(*) filter (where feature = 'sequence') as routes
  from private.mobile_feature_usage u join settings s
    on u.first_month = s.month_start and u.is_dev = s.dev
  group by user_id
)
select s.month_start, s.dev, count(d.user_id) as active_drivers,
  coalesce(sum(imports),0) as manifest_imports, coalesce(sum(routes),0) as smart_routes,
  count(*) filter (where imports >= 3) as drivers_reached_three_imports,
  count(*) filter (where routes >= 3) as drivers_reached_three_routes,
  count(*) filter (where imports > 3) as drivers_over_three_imports,
  count(*) filter (where routes > 3) as drivers_over_three_routes,
  count(*) filter (where imports > 3 or routes > 3) as drivers_over_either_limit
from settings s left join drivers d on true
group by s.month_start, s.dev;
