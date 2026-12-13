begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id,email,created_at,updated_at)
select ('94000000-0000-4000-8000-00000000000'||n)::uuid, 'pin-'||n||'@example.invalid',now(),now()
from generate_series(1,4) n;
insert into public.profiles(id,username)
select ('94000000-0000-4000-8000-00000000000'||n)::uuid, 'Pin Test '||n
from generate_series(1,4) n;
insert into public.mfi_stops(id,name,address,lat,lng,user_id,moderation_status,entrance_lat,entrance_lng)
select 'pin-'||n, 'Pin '||n, n||' Test Street',-41+n*0.00001,149,
 '94000000-0000-4000-8000-000000000002',
 case when n=0 then 'hidden' else 'visible' end,
 case when n=2 then -41 end, case when n=2 then 149 end
from generate_series(0,501) n;
insert into public.mfi_reports(stop_id,user_id,notes,moderation_status)
select 'pin-'||n, ('94000000-0000-4000-8000-00000000000'||case when n in (3,4) then n else 2 end)::uuid,
 'Private test detail',case when n=5 then 'hidden' else 'visible' end
from generate_series(0,501) n where n not in (2,6);
insert into public.mfi_report_votes(report_id,user_id,vote_value)
select r.id, ('94000000-0000-4000-8000-00000000000'||n)::uuid,
 case when n=4 then -1 else 1 end
from public.mfi_reports r cross join generate_series(1,4) n
where r.stop_id in ('pin-3','pin-4','pin-5','pin-7','pin-8') and n<>2
 and (n<>4 or r.stop_id='pin-8');
insert into public.mfi_reports(stop_id,user_id,notes,moderation_status)
values ('pin-9','94000000-0000-4000-8000-000000000001','Second report','visible');
insert into public.mfi_report_votes(report_id,user_id,vote_value)
select id,'94000000-0000-4000-8000-000000000003',1
from public.mfi_reports where stop_id='pin-9';
insert into public.blocked_contributors(blocking_user_id,blocked_user_id)
values ('94000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000003');
insert into private.contributor_restrictions(user_id,reason,created_by)
values ('94000000-0000-4000-8000-000000000004','Fictional test','94000000-0000-4000-8000-000000000001');
update private.freightiq_read_guard_config set enabled=true,
 request_capacity=10000,metadata_capacity=10000,detail_capacity=10000,
 request_refill=3,metadata_refill=3,detail_refill=3;
set local "request.jwt.claim.sub"='94000000-0000-4000-8000-000000000001';
set local "request.method"='POST';
set local "request.headers"='{}';
create temp table initial_budget as select count(*) as total from private.freightiq_read_guard_buckets
 where requests=9999 and metadata=9500 and detail=10000;
create temp table pin_result as
select public.read_freightiq_guarded_v1('map_bounds',
 '{"p_south_lat":-41.001,"p_west_lng":148.999,"p_north_lat":-40.99,"p_east_lng":149.001,"p_result_limit":550,"p_include_intel":true}') result;
select is(jsonb_array_length(result->'data'),500,'viewport remains capped at 500') from pin_result;
select is((select count(*) from private.freightiq_read_guard_buckets
 where requests=9999 and metadata=9500 and detail=10000),
 (select total+1 from initial_budget),'one map request charges 500 metadata rows and zero detail reads');
create temp view pin_rows as select p from pin_result, jsonb_array_elements(result->'data') p;
select is((select count(*) from pin_rows where p->>'id' in ('pin-0','pin-501')),0::bigint,'hidden and over-limit stops stay excluded');
select is((select p->>'pin_status' from pin_rows where p->>'id'='pin-1'),'intel','a partial report counts');
select is((select p->>'pin_status' from pin_rows where p->>'id'='pin-2'),'intel','a delivery zone alone counts');
select is((select count(*) from pin_rows where p->>'id' in ('pin-3','pin-4','pin-5','pin-6') and p->>'pin_status'='empty'),4::bigint,'blocked, restricted, hidden and missing reports do not count');
select is((select p->>'pin_status' from pin_rows where p->>'id'='pin-7'),'upvoted','two net upvotes turn a partial report yellow');
select is((select p->>'pin_status' from pin_rows where p->>'id'='pin-8'),'intel','one downvote offsets one of two upvotes');
select is((select p->>'pin_status' from pin_rows where p->>'id'='pin-9'),'upvoted','votes combine across visible reports');
select ok((select bool_and((p - array['id','name','address','lat','lng','pin_status'])='{}' and p ? 'pin_status' and p->>'pin_status' in ('empty','intel','upvoted')) from pin_rows),'only a pin status is added');
select ok(not (public.read_freightiq_guarded_v1('map_bounds',
 '{"p_south_lat":-41.001,"p_west_lng":148.999,"p_north_lat":-40.99,"p_east_lng":149.001,"p_result_limit":1}')->'data'->0 ? 'pin_status'),'original client response is unchanged');
select ok(not has_function_privilege('authenticated','private.dispatch_freightiq_guarded_read(text,jsonb)','execute'),'no new direct access');
select * from finish();
rollback;
