-- Reuse the verified account, exemption and item checks without claiming a use.
create function private.mobile_allowance_remaining(p_user_id uuid, p_feature text, p_item_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  period_start date := date_trunc('month', now() at time zone 'America/Denver')::date;
  access_state text := private.mobile_allowance(p_user_id, p_feature, p_item_key, 'check', null);
  monthly_limit constant integer := 3;
begin
  if access_state = 'unlimited' then return null; end if;
  return (
    select jsonb_build_object(
      'remaining', greatest(0, monthly_limit - count(*)),
      'total', monthly_limit,
      'included', access_state = 'included',
      'reset_seconds', ceil(extract(epoch from
        (((period_start + interval '1 month') at time zone 'America/Denver') - now())))
    )
    from private.mobile_allowance_uses
    where user_id = p_user_id and feature = p_feature and allowance_month = period_start
  );
end $$;

create function public.mobile_allowance_remaining(p_user_id uuid, p_feature text, p_item_key text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.mobile_allowance_remaining(p_user_id, p_feature, p_item_key)
$$;
revoke all on function private.mobile_allowance_remaining(uuid,text,text),
  public.mobile_allowance_remaining(uuid,text,text) from public, anon, authenticated;
grant execute on function private.mobile_allowance_remaining(uuid,text,text),
  public.mobile_allowance_remaining(uuid,text,text) to authenticated;
