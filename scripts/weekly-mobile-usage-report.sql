-- Owner only. Last completed Friday 6 PM Denver cutoff, including late receipts.
-- An empty instrumented population cannot establish zero usage across older builds.
with cutoff as (
  select date_trunc('week', (now() at time zone 'America/Denver') + interval '54 hours')::date - 3 as friday
), periods as (
  select 'week' as period, friday from cutoff
  union all select 'month_to_date', friday from cutoff
), drivers as (
  select p.period, p.friday, u.user_id,
    count(*) filter (where feature = 'manifest') as imports,
    count(*) filter (where feature = 'sequence') as routes
  from periods p left join private.mobile_feature_usage u
    on not u.is_dev and u.week_ending <= p.friday
    and case when p.period = 'week' then u.week_ending = p.friday
             else u.first_month = date_trunc('month', p.friday::timestamp)::date end
  group by p.period, p.friday, u.user_id
)
select friday, period, count(user_id) as active_drivers,
  sum(imports) as manifest_imports, sum(routes) as smart_routes,
  case when period = 'month_to_date' then count(*) filter (where imports >= 3) end as reached_three_imports,
  case when period = 'month_to_date' then count(*) filter (where routes >= 3) end as reached_three_routes,
  case when period = 'month_to_date' then count(*) filter (where imports > 3) end as over_three_imports,
  case when period = 'month_to_date' then count(*) filter (where routes > 3) end as over_three_routes,
  case when period = 'month_to_date' then count(*) filter (where imports > 3 or routes > 3) end as over_either
from drivers group by friday, period order by period desc;
