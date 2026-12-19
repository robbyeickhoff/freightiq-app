-- Two stops establish a preference but cannot establish an approach.
-- Preserve all existing shape, same-area, candidate and access checks.
alter table public.route_learning_reports
  drop constraint route_learning_reports_before_cells_check,
  add constraint route_learning_reports_before_cells_check check (
    cardinality(before_cells) between 4 and 50 and cardinality(before_cells) % 2 = 0
    and array_ndims(before_cells) = 1 and array_lower(before_cells, 1) = 1
    and array_position(before_cells, null) is null
  ),
  add constraint route_learning_two_stop_review_only check (
    cardinality(before_cells) <> 4 or (
      after_cells = before_cells[3:4] || before_cells[1:2]
      and reviewed_scope is null and candidate_cells is null and candidate_flow is null
    )
  );
