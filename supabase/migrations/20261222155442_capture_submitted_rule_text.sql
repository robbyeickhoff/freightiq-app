-- Preserve the final driver-authored copy only on the private report.
-- Older clients and reasons-only reports omit this column.
alter table public.route_learning_reports
  add column submitted_rule_text text
  constraint route_learning_submitted_rule_text_valid check (
    submitted_rule_text is null or (
      char_length(submitted_rule_text) between 1 and 300
      and submitted_rule_text ~ '[^[:space:]]'
    )
  );

grant insert (submitted_rule_text) on public.route_learning_reports to authenticated;
comment on column public.route_learning_reports.submitted_rule_text is
  'Exact final draft for private review. Never automatically publish as shared guidance.';
notify pgrst, 'reload schema';
