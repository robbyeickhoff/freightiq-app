-- Route-flow candidates contain coarse delivery areas only.
create function public.route_learning_flow_valid(before_cells integer[], after_cells integer[], flow jsonb)
returns boolean language sql immutable strict set search_path = '' as $$
  with routes as (
    select route.kind, stop.i, jsonb_build_array(route.cells[stop.i], route.cells[stop.i + 1]) as cell
    from (values ('before', before_cells), ('after', after_cells)) as route(kind, cells)
    cross join lateral pg_catalog.generate_series(1, pg_catalog.cardinality(route.cells), 2) as stop(i)
  ), runs as (
    select *, lag(cell) over (partition by kind order by i) as previous
    from routes
  ), area_orders as (
    select kind, jsonb_agg(cell order by i) as areas
    from runs where cell is distinct from previous group by kind
  ), patterns as (
    select kind,
      case kind when 'before' then flow->'original' else flow->'preferred' end as service_order,
      areas
    from area_orders
  ), windows as (
    select kind, service_order, areas, start.i
    from patterns
    cross join lateral pg_catalog.generate_series(0, jsonb_array_length(areas) - 1) as start(i)
    where jsonb_typeof(service_order) = 'array'
  )
  select case when jsonb_typeof(flow) <> 'object'
    or not flow ?& array['approach','exit','original','preferred']
    or flow - array['approach','exit','original','preferred'] <> '{}'::jsonb
    or jsonb_typeof(flow->'original') <> 'array'
    or jsonb_typeof(flow->'preferred') <> 'array' then false
    else jsonb_array_length(flow->'original') between 2 and 23
      and jsonb_array_length(flow->'original') = jsonb_array_length(flow->'preferred')
      and flow->'original' <> flow->'preferred'
      and (flow->'original') @> (flow->'preferred') and (flow->'preferred') @> (flow->'original')
      and (select count(distinct cell) from jsonb_array_elements(
        jsonb_build_array(flow->'approach', flow->'exit') || (flow->'original')) as cells(cell))
        = jsonb_array_length(flow->'original') + 2
      and not exists (select 1 from routes where (cell->>0)::integer not between -9000 and 9000
        or (cell->>1)::integer not between -18000 and 18000)
      and (select count(distinct kind) from windows
        where areas->i = flow->'approach'
          and areas->(i + jsonb_array_length(service_order) + 1) = flow->'exit'
          and service_order = (
            select jsonb_agg(areas->j order by j)
            from pg_catalog.generate_series(i + 1, i + jsonb_array_length(service_order)) as step(j)
          )) = 2
  end
$$;
revoke all on function public.route_learning_flow_valid(integer[], integer[], jsonb) from public, anon;
grant execute on function public.route_learning_flow_valid(integer[], integer[], jsonb) to authenticated, service_role;

alter table public.route_learning_reports add column candidate_flow jsonb
  check (candidate_flow is null or (candidate_cells is null
    and public.route_learning_flow_valid(before_cells, after_cells, candidate_flow)));
grant insert (candidate_flow) on public.route_learning_reports to authenticated;

create view public.route_learning_flow_candidates with (security_invoker = true) as
select candidate_flow, count(distinct user_id) as drivers, count(*) as reports
from public.route_learning_reports where candidate_flow is not null
group by candidate_flow;
revoke all on public.route_learning_flow_candidates from public, anon, authenticated;
grant select on public.route_learning_flow_candidates to service_role;
