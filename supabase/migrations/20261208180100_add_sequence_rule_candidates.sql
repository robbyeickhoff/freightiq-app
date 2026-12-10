-- Share only coarse cells tied to a driver's submitted correction.
create function public.route_learning_candidate_valid(before_cells integer[], after_cells integer[], candidate integer[])
returns boolean language sql immutable strict set search_path = '' as $$
  with positions as (
    select
      min(i) filter (where before_cells[i:i+1] = candidate[3:4]) as old_earlier,
      min(i) filter (where before_cells[i:i+1] = candidate[5:6]) as old_later,
      min(i) filter (where after_cells[i:i+1] = candidate[1:2]) as entry,
      min(i) filter (where after_cells[i:i+1] = candidate[3:4]) as earlier,
      min(i) filter (where after_cells[i:i+1] = candidate[5:6]) as later
    from pg_catalog.generate_series(1,pg_catalog.cardinality(after_cells),2) as stop(i)
  )
  select coalesce(pg_catalog.cardinality(candidate) = 6
    and pg_catalog.array_ndims(candidate) = 1 and pg_catalog.array_lower(candidate,1) = 1
    and pg_catalog.array_position(candidate,null) is null
    and candidate[1] between -9000 and 9000 and candidate[2] between -18000 and 18000
    and candidate[3] between -9000 and 9000 and candidate[4] between -18000 and 18000
    and candidate[5] between -9000 and 9000 and candidate[6] between -18000 and 18000
    and old_earlier > old_later and entry < earlier and earlier < later, false)
  from positions
$$;
revoke all on function public.route_learning_candidate_valid(integer[],integer[],integer[]) from public, anon;
grant execute on function public.route_learning_candidate_valid(integer[],integer[],integer[]) to authenticated, service_role;

alter table public.route_learning_reports add column candidate_cells integer[]
  check (candidate_cells is null or public.route_learning_candidate_valid(before_cells,after_cells,candidate_cells));
grant insert (candidate_cells) on public.route_learning_reports to authenticated;

-- Count evidence without publishing guidance or exposing individual reports.
create view public.route_learning_rule_candidates with (security_invoker = true) as
with evidence as (
  select candidate_cells[1:2] as entry_cell, candidate_cells[3:4] as earlier_cell,
    candidate_cells[5:6] as later_cell, count(distinct user_id) as drivers, count(*) as reports
  from public.route_learning_reports
  where candidate_cells is not null
  group by candidate_cells
)
select e.entry_cell,e.earlier_cell,e.later_cell,e.drivers,e.reports,
  coalesce(opposed.drivers,0) as opposing_drivers
from evidence e left join evidence opposed
  on opposed.entry_cell=e.entry_cell and opposed.earlier_cell=e.later_cell and opposed.later_cell=e.earlier_cell;
revoke all on public.route_learning_rule_candidates from public, anon, authenticated;
grant select on public.route_learning_rule_candidates to service_role;
