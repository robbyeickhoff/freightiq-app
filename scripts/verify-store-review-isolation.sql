-- Run in a single transaction. No test data should survive.
begin;
do $test$
declare
 driver uuid:=gen_random_uuid(); reviewer uuid; sid text:=gen_random_uuid()::text;
 shared_id text:=gen_random_uuid()::text; report uuid; review_report uuid; n int:=0; op uuid;
begin
 insert into auth.users(id,email,email_confirmed_at) values(driver,driver::text||'@example.invalid',now());
 insert into public.profiles(id,username,tractor_type) values(driver,'QA'||left(driver::text,7),'Single Axle Day Cab');
 perform set_config('request.jwt.claim.sub',driver::text,true);
 perform public.create_freightiq_stop_v1(shared_id,'Control','Test',39,-108);
 report:=public.save_freightiq_report_v1(shared_id,p_notes=>'control');
 if not exists(select from public.mfi_stops where id=shared_id and moderation_status='visible')
 or not exists(select from public.mfi_reports where id=report and moderation_status='visible') then raise exception 'driver visibility'; end if;
 for reviewer in select user_id from private.store_reviewers join auth.users on id=user_id where banned_until is null loop
   n:=n+1;
   sid:=gen_random_uuid()::text;
   perform set_config('request.jwt.claim.sub',reviewer::text,true);
   perform public.apply_offline_stop_change_v1(gen_random_uuid(),reviewer,sid,'create',
    '{"name":"Private QA","address":"Test","lat":39,"lng":-108}');
   perform public.edit_freightiq_stop_v1(sid,'Private updated',null);
   review_report:=public.save_freightiq_report_v1(shared_id,p_notes=>'private');
   if not exists(select from public.mfi_stops where id=sid and moderation_status='hidden' and name='Private updated')
   or not exists(select from public.mfi_reports where id=review_report and moderation_status='hidden') then raise exception 'reviewer visibility'; end if;
   perform public.set_freightiq_report_vote_v1(report,1);
   if exists(select from public.mfi_report_votes where report_id=report)
   or not exists(select from private.store_review_votes where report_id=report and user_id=reviewer) then raise exception 'vote leak'; end if;
   perform public.set_freightiq_report_vote_v1(report,null);
   if exists(select from private.store_review_votes where report_id=report) then raise exception 'vote removal'; end if;
   perform public.save_stop_road_section_v1(shared_id,gen_random_uuid(),0,
     '{"road":"QA","coordinates":[{"latitude":39,"longitude":-108},{"latitude":39.01,"longitude":-108}],"exclusionPoints":[{"latitude":39,"longitude":-108}]}');
   if jsonb_array_length(private.list_stop_road_sections(shared_id))<>1 then raise exception 'own road'; end if;
   insert into public.operations_updates(author_user_id,area_id,category,message,expires_at)
     select reviewer,id,'weather_road_conditions',sid,now()+interval '1 hour' from public.operations_areas where slug='grand-junction' returning id into strict op;
   if position(op::text in public.get_operations_board('grand-junction',false)::text)=0 then raise exception 'own operations'; end if;
   perform set_config('request.jwt.claim.sub',driver::text,true);
   if jsonb_array_length(private.list_stop_road_sections(shared_id))<>0
   or position(op::text in public.get_operations_board('grand-junction',false)::text)>0 then raise exception 'shared road or operations'; end if;
   if exists(select from public.list_freightiq_driver_stops(reviewer,100,0))
   or exists(select from public.list_freightiq_stop_reports_v1(shared_id) where id=review_report)
   or not exists(select from public.list_freightiq_stop_reports_v1(shared_id) where id=report)
   then raise exception 'public read'; end if;
 end loop;
 if n<>2 or has_table_privilege('authenticated','private.store_reviewers','select') then raise exception 'review membership'; end if;
end $test$;
select 'passed' as reviewer_isolation;
rollback;
