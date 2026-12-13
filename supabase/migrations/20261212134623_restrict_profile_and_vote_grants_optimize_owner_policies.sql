-- Retain the existing SELECT policies and all service/owner permissions.
-- resolve_referral_code runs as its caller, including before account creation.
set local lock_timeout = '3s';

revoke all privileges on table public.profiles from public, anon, authenticated;
grant select (username, referral_code) on public.profiles to anon;
grant select on public.profiles to authenticated;

-- PostgREST merge-duplicates includes id in the UPDATE list. Both sides
-- of profiles_update_own require the same signed-in id. Photo writes still
-- pass through the existing Founding Driver enrollment/path trigger.
grant insert (id, username, tractor_type, profile_image_path),
      update (id, username, tractor_type, profile_image_path)
  on public.profiles to authenticated;

-- Current clients vote through set_freightiq_report_vote_v1. The guarded
-- read and vote functions retain their owner access, including older clients'
-- report_reputation operation. Do not reopen direct table reads.
revoke all privileges on table public.mfi_report_votes from public, anon, authenticated;

revoke all privileges on table
  public.founding_driver_active_day_totals,
  public.founding_driver_qualifying_stop_totals,
  public.referral_progress
  from public, anon, authenticated;
grant select on table
  public.founding_driver_active_day_totals,
  public.founding_driver_qualifying_stop_totals,
  public.referral_progress
  to authenticated;

-- Keep policy identities, roles, commands and ownership semantics intact.
alter policy profiles_insert_own on public.profiles
  with check ((select auth.uid()) = id);
alter policy profiles_update_own on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

alter policy mfi_reports_insert_own on public.mfi_reports
  with check ((select auth.uid()) = user_id);
alter policy mfi_reports_update_own on public.mfi_reports
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
alter policy mfi_reports_delete_own on public.mfi_reports
  using ((select auth.uid()) = user_id);

alter policy mfi_report_votes_insert_own on public.mfi_report_votes
  with check ((select auth.uid()) = user_id);
alter policy mfi_report_votes_update_own on public.mfi_report_votes
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
alter policy mfi_report_votes_delete_own on public.mfi_report_votes
  using ((select auth.uid()) = user_id);
