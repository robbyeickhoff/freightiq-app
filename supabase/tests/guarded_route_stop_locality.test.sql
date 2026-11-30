begin;
select set_config('request.jwt.claims','{"sub":"8ffeb21f-0034-441e-a2e0-ef574a4ecc98","role":"authenticated"}',true);
insert into public.mfi_stops(id,name,address,lat,lng,user_id,moderation_status,city,state_code,country_code)
values ('manifest-locality-test','Manifest locality fixture','305 Society Dr Unit A2',37.94,-107.85,'8ffeb21f-0034-441e-a2e0-ef574a4ecc98','visible','Telluride','CO','US');
do $test$
declare result jsonb; expected jsonb;
begin
  select to_jsonb(r)||jsonb_build_object('city','Telluride','state_code','CO','country_code','US') into expected
  from public.get_freightiq_route_stops_v1(array['manifest-locality-test']) r;
  result := private.dispatch_freightiq_guarded_read('route_stops','{"p_stop_ids":["manifest-locality-test","nonexistent-locality-test"]}');
  if result <> jsonb_build_array(expected) then raise exception 'Locality enrichment changed existing fields or row selection'; end if;
  begin
    perform private.dispatch_freightiq_guarded_read('route_stops',jsonb_build_object('p_stop_ids',array_fill('manifest-locality-test'::text,array[51])));
    raise exception 'Row limit was not enforced';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claims','{}',true);
  begin
    perform private.dispatch_freightiq_guarded_read('route_stops','{"p_stop_ids":["manifest-locality-test"]}');
    raise exception 'Missing authentication was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$test$;
rollback;
