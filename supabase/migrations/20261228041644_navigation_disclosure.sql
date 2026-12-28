-- Single acknowledgment per driver across devices. No trip or location data.
create table private.navigation_disclosure_acknowledgments (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table private.navigation_disclosure_acknowledgments enable row level security;
revoke all on private.navigation_disclosure_acknowledgments from public, anon, authenticated, service_role;

create function private.navigation_disclosure(p_user_id uuid, p_acknowledge boolean)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_user_id is null or p_user_id is distinct from auth.uid()
     or not private.current_driver_is_verified() then
    raise exception 'Verified account required' using errcode = '42501';
  end if;
  if exists(select from public.route_learning_pilot_accounts where user_id = p_user_id) then
    return 'exempt';
  end if;
  if p_acknowledge then
    insert into private.navigation_disclosure_acknowledgments(user_id)
      values (p_user_id) on conflict do nothing;
    return 'acknowledged';
  end if;
  if exists(select from private.navigation_disclosure_acknowledgments where user_id = p_user_id) then
    return 'acknowledged';
  end if;
  return 'show';
end $$;

create function public.navigation_disclosure(p_user_id uuid, p_acknowledge boolean default false)
returns text language sql security invoker set search_path = '' as $$
  select private.navigation_disclosure(p_user_id, p_acknowledge)
$$;
revoke all on function private.navigation_disclosure(uuid,boolean),
  public.navigation_disclosure(uuid,boolean) from public, anon, authenticated, service_role;
grant execute on function private.navigation_disclosure(uuid,boolean),
  public.navigation_disclosure(uuid,boolean) to authenticated;
