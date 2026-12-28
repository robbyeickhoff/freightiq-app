-- The client returns the driver's own submitted wording to confirm delivery.
-- Keep existing insert columns, reviewer-only approval and tester grants intact.
alter policy "Read own learning reports" on public.route_learning_reports
  using (user_id = (select auth.uid()) and (select private.current_driver_is_verified()));

alter policy "Submit own learning reports" on public.route_learning_reports
  with check (user_id = (select auth.uid()) and (select private.current_driver_is_verified()));
