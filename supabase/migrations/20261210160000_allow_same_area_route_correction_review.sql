-- Anonymous stop positions let reviewers see a move inside the same coarse area.
create function public.route_learning_manual_order_valid(cells integer[], after_order integer[])
returns boolean language sql immutable strict set search_path = ''
as $$
  select coalesce(
    array_ndims(after_order) = 1
    and array_lower(after_order, 1) = 1
    and array(
      select position from unnest(after_order) as item(position) order by position
    ) = array(select generate_series(1, cardinality(cells) / 2))
    and after_order <> array(select generate_series(1, cardinality(cells) / 2))
    and not exists (
      select 1
      from unnest(after_order) with ordinality as item(original_position, new_position)
      where cells[original_position * 2 - 1 : original_position * 2]
        is distinct from cells[new_position::integer * 2 - 1 : new_position::integer * 2]
    ), false);
$$;

revoke all on function public.route_learning_manual_order_valid(integer[], integer[]) from public, anon;
grant execute on function public.route_learning_manual_order_valid(integer[], integer[]) to authenticated, service_role;

alter table public.route_learning_reports
  add column manual_after_order integer[],
  drop constraint route_learning_reports_check1,
  add constraint route_learning_report_order_check check (
    cardinality(after_cells) = cardinality(before_cells)
    and array_ndims(after_cells) = 1
    and array_lower(after_cells, 1) = 1
    and array_position(after_cells, null) is null
    and (
      (after_cells <> before_cells and manual_after_order is null)
      or (
        after_cells = before_cells
        and manual_after_order is not null
        and candidate_cells is null
        and candidate_flow is null
        and public.route_learning_manual_order_valid(before_cells, manual_after_order)
      )
    )
  );

grant insert (manual_after_order) on public.route_learning_reports to authenticated;
