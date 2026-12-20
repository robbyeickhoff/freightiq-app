-- Private testing only. Revisit the automatic grant before public launch.
-- Keep the existing user-scoped access checks on both platforms and services.
create function private.sync_verified_driver_access()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null and new.deleted_at is null
     and not coalesce(new.is_anonymous, false) then
    insert into public.route_learning_pilot_accounts (user_id)
    values (new.id) on conflict (user_id) do nothing;
  elsif tg_op = 'UPDATE' then
    delete from public.route_learning_pilot_accounts where user_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function private.sync_verified_driver_access() from public, anon, authenticated;

create trigger sync_verified_driver_access
after insert or update of email_confirmed_at, deleted_at, is_anonymous on auth.users
for each row execute function private.sync_verified_driver_access();

insert into public.route_learning_pilot_accounts (user_id)
select id from auth.users
where email_confirmed_at is not null and deleted_at is null and not coalesce(is_anonymous, false)
on conflict (user_id) do nothing;
