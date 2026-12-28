-- The existing membership rows are the tester roster. Keep every account ID,
-- including testers whose app email differs from their invitation email.
-- Stop granting membership during signup. Account deletion still cascades.
drop trigger sync_verified_driver_access on auth.users;
drop function private.sync_verified_driver_access();

-- Check the caller at read time so temporary loss of verification suspends
-- access without discarding a tester's grant. Never accept a caller-supplied ID.
create function private.current_driver_is_verified()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = (select auth.uid())
      and email_confirmed_at is not null
      and deleted_at is null
      and not coalesce(is_anonymous, false)
  );
$$;
revoke all on function private.current_driver_is_verified() from public, anon, authenticated;
grant execute on function private.current_driver_is_verified() to authenticated;

alter policy "Read own learning membership" on public.route_learning_pilot_accounts
  using (user_id = (select auth.uid()) and (select private.current_driver_is_verified()));
