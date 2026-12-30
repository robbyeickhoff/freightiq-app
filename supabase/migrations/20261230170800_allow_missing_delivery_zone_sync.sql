-- Retain program credit, owner permissions, locking and replay protection.
-- Only the authenticated offline sync path can use the empty-zone fallback.
create or replace function public.apply_offline_stop_change_v1(
  p_change_id uuid, p_user_id uuid, p_stop_id text, p_kind text, p_payload jsonb,
  p_expected jsonb default '{}'::jsonb, p_after_id uuid default null
) returns jsonb language plpgsql volatile security definer set search_path = '' set lock_timeout = '500ms' as $$
declare
  u uuid := auth.uid(); s public.mfi_stops%rowtype; r public.mfi_reports%rowtype;
  result jsonb; previous jsonb; actual jsonb; wanted jsonb := p_expected;
  report_id uuid; ok boolean; k text;
begin
  if u is null or u is distinct from p_user_id or not exists(select 1 from auth.users where id=u) then raise exception using errcode='42501',message='Sign in to sync your changes.'; end if;
  if p_change_id is null or nullif(pg_catalog.btrim(p_stop_id),'') is null
    or p_kind not in ('create','details','report','zone','move')
    or pg_catalog.jsonb_typeof(p_payload) <> 'object'
    or pg_catalog.jsonb_typeof(p_expected) <> 'object'
    or pg_catalog.octet_length(p_payload::text)>65536 then
    raise exception using errcode='22023',message='Invalid saved change.';
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(u::text||p_change_id::text,0)) then
    raise exception using errcode='55P03',message='Stop sync is busy. Retry the saved change.';
  end if;
  select x.result into result from private.offline_stop_change_receipts x where x.user_id=u and x.change_id=p_change_id;
  if found then return result; end if;
  -- Serialize edits at this stop, including separate operation IDs from the same device.
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('offline-stop:'||p_stop_id,0)) then
    raise exception using errcode='55P03',message='Stop sync is busy. Retry the saved change.';
  end if;
  select * into s from public.mfi_stops where id=p_stop_id for update;
  if p_kind='create' then
    if s.id is not null then raise exception using errcode='23505',message='This stop ID already exists. Review before syncing.'; end if;
    perform public.create_freightiq_stop_v1(p_stop_id,p_payload->>'name',p_payload->>'address',
      (p_payload->>'lat')::double precision,(p_payload->>'lng')::double precision,
      p_payload->>'city',p_payload->>'stateCode',p_payload->>'countryCode');
  else
    if s.id is null or s.removed_at is not null or (s.moderation_status<>'visible' and s.user_id is distinct from u) then
      raise exception using errcode='42501',message='This stop is no longer available.';
    end if;
    -- Check edit authority before returning any shared conflict values.
    if p_kind='details' and s.user_id is distinct from u and not private.is_trusted_stop_editor() then
      raise exception using errcode='42501',message='You do not have permission to edit this stop.';
    end if;
    if p_kind='move' and not private.can_move_freightiq_stop(p_stop_id) then
      raise exception using errcode='42501',message='You do not have permission to move this stop.';
    end if;
    -- Contributors can fill a missing DZ, not inspect/replace another owner's DZ.
    -- The existing program setters still validate enrollment/dates before any write.
    if p_kind='zone' and s.user_id is distinct from u and not private.is_trusted_stop_editor()
       and (s.entrance_lat is not null or s.entrance_lng is not null or p_payload->>'lat' is null) then
      raise exception using errcode='42501',message='You do not have permission to change this Delivery Zone.';
    end if;
    if p_kind='zone' and (p_payload->>'lat' is not null or p_payload->>'lng' is not null) then
      if pg_catalog.jsonb_typeof(p_payload->'lat') is distinct from 'number'
         or pg_catalog.jsonb_typeof(p_payload->'lng') is distinct from 'number'
         or (p_payload->>'lat')::numeric not between -90 and 90
         or (p_payload->>'lng')::numeric not between -180 and 180 then
        raise exception using errcode='22023',message='Invalid Delivery Zone pin.';
      end if;
    end if;
    select * into r from public.mfi_reports where stop_id=p_stop_id and user_id=u order by updated_at desc limit 1 for update;
    actual := case p_kind
      when 'details' then pg_catalog.jsonb_build_object('name',s.name,'address',s.address)
      when 'zone' then pg_catalog.jsonb_build_object('entrance_lat',s.entrance_lat,'entrance_lng',s.entrance_lng)
      when 'move' then pg_catalog.jsonb_build_object('address',s.address,'lat',s.lat,'lng',s.lng,'entrance_lat',s.entrance_lat,'entrance_lng',s.entrance_lng)
      when 'report' then pg_catalog.jsonb_build_object('report',private.read_owned_freightiq_report(p_stop_id))
    end;
    if p_after_id is not null then
      select x.result into previous from private.offline_stop_change_receipts x where x.user_id=u and x.change_id=p_after_id and x.stop_id=p_stop_id;
      if not found then raise exception using errcode='PT409',message='An earlier change needs to sync first.'; end if;
      -- Only a report needs ID reconciliation (the server assigns its report ID).
      -- Never replace a name/address/DZ baseline with an unrelated operation's
      -- newer snapshot: that would hide another driver's intervening edit.
      if p_kind='report' then
        while previous is not null loop
          if previous->>'kind'='report' then
            wanted := pg_catalog.jsonb_set(wanted,array['report'],previous->'state'->'report');
            exit;
          end if;
          if previous->>'after_id' is null then exit; end if;
          select x.result into previous from private.offline_stop_change_receipts x
            where x.user_id=u and x.change_id=(previous->>'after_id')::uuid and x.stop_id=p_stop_id;
        end loop;
      end if;
    end if;
    if wanted='{}'::jsonb then
      raise exception using errcode='PT409',message='Reload this stop before syncing your change.',detail=actual::text;
    end if;
    for k in select pg_catalog.jsonb_object_keys(wanted) loop
      if not (actual ? k) or actual->k is distinct from wanted->k then
        raise exception using errcode='PT409',message='This stop changed since you edited it. Review your saved change.',detail=actual::text;
      end if;
    end loop;
    if p_kind='details' then
      ok := public.edit_freightiq_stop_v1(p_stop_id,p_payload->>'name',p_payload->>'address');
    elsif p_kind='zone' then
      ok := public.set_founding_driver_delivery_zone(p_stop_id,(p_payload->>'lat')::double precision,(p_payload->>'lng')::double precision);
      if not coalesce(ok,false) then ok := public.set_referral_delivery_zone(p_stop_id,(p_payload->>'lat')::double precision,(p_payload->>'lng')::double precision); end if;
      if not coalesce(ok,false) then ok := public.set_owned_freightiq_delivery_zone_v1(p_stop_id,(p_payload->>'lat')::double precision,(p_payload->>'lng')::double precision); end if;
      -- Under the existing row lock, require an empty baseline AND an empty
      -- visible stop. Never replace, clear or repair a partially populated pin.
      if not coalesce(ok,false)
         and wanted = '{"entrance_lat":null,"entrance_lng":null}'::jsonb
         and p_payload->>'lat' is not null and p_payload->>'lng' is not null
         and not private.is_contributor_restricted(u) and not private.is_store_reviewer(u)
         and exists(select from auth.users a where a.id=u and a.email_confirmed_at is not null
           and a.deleted_at is null and a.is_anonymous is false
           and (a.banned_until is null or a.banned_until <= pg_catalog.now())) then
        update public.mfi_stops
          set entrance_lat=(p_payload->>'lat')::double precision,
              entrance_lng=(p_payload->>'lng')::double precision, updated_at=pg_catalog.now()
          where id=p_stop_id and removed_at is null and moderation_status='visible'
            and entrance_lat is null and entrance_lng is null;
        ok := found;
      end if;
    elsif p_kind='move' then
      ok := public.move_freightiq_stop_v1(p_stop_id,actual,p_payload);
    elsif p_kind='report' then
      report_id := public.save_freightiq_report_v1(p_stop_id,r.id,
        p_payload->>'deliver_from_type',p_payload->>'deliver_from_details',p_payload->>'approach_hint',
        (p_payload->>'back_in_required')::boolean,p_payload->>'truck_fit',p_payload->>'contact',p_payload->>'notes',
        p_payload->>'tractor_type',p_payload->>'delivery_type',p_payload->>'contact_name',
        nullif(p_payload->'contact_phones','null'::jsonb),p_payload->>'check_in_notes',nullif(p_payload->'contact_people','null'::jsonb));
      ok := report_id is not null;
    end if;
    if not coalesce(ok,false) then raise exception using errcode='42501',message='Your permission to save this change could not be confirmed.'; end if;
  end if;
  select * into s from public.mfi_stops where id=p_stop_id;
  select * into r from public.mfi_reports where stop_id=p_stop_id and user_id=u order by updated_at desc limit 1;
  -- A contribution receipt must never become an unmetered shared-stop reader.
  actual := case p_kind
    when 'report' then pg_catalog.jsonb_build_object('report',private.read_owned_freightiq_report(p_stop_id))
    when 'zone' then pg_catalog.jsonb_build_object('entrance_lat',s.entrance_lat,'entrance_lng',s.entrance_lng)
    else pg_catalog.jsonb_build_object('name',s.name,'address',s.address,'lat',s.lat,'lng',s.lng,
      'entrance_lat',s.entrance_lat,'entrance_lng',s.entrance_lng)
  end;
  result := pg_catalog.jsonb_build_object('saved',true,'kind',p_kind,'after_id',p_after_id,'state',actual);
  insert into private.offline_stop_change_receipts(user_id,change_id,stop_id,result) values(u,p_change_id,p_stop_id,result);
  return result;
end;
$$;
