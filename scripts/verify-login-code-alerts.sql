-- Transaction only. pg_net sends only on commit.
begin;
do $test$
declare actor uuid:=gen_random_uuid(); t timestamptz:=clock_timestamp(); aid uuid;
begin
 insert into auth.users(id,email,email_confirmed_at) values(actor,actor::text||'@example.invalid',t);
 update auth.users set last_sign_in_at=t where id=actor;
 if exists(select from private.login_code_alerts where user_id=actor) then raise exception 'password alone alerted'; end if;
 update auth.users set recovery_sent_at=t+interval '1 second' where id=actor;
 update auth.users set recovery_sent_at=recovery_sent_at where id=actor;
 select id into strict aid from private.login_code_alerts where user_id=actor;
 update auth.users set last_sign_in_at=t+interval '2 seconds' where id=actor;
 update private.login_code_alerts set lookup_done=true where id=aid;
 perform private.dispatch_code_mail();
 if (select count(*) from private.code_mail where alert_id=aid and request_id is not null)<>2
 or not exists(select from private.code_mail where alert_id=aid and followup and payload->>'signedIn' is not null)
 or exists(select from private.code_mail where alert_id=aid and not followup and payload->>'signedIn' is not null)
 then raise exception 'wrong follow-up'; end if;
 update auth.users set recovery_sent_at=t+interval '3 seconds' where id=actor;
 update auth.users set last_sign_in_at=t+interval '2 hours' where id=actor;
 if exists(select from private.login_code_alerts where user_id=actor and id<>aid and signed_in is not null)
 then raise exception 'stale match'; end if;
 if has_table_privilege('authenticated','private.login_code_alerts','select')
 or has_function_privilege('anon','private.dispatch_code_mail()','execute') then raise exception 'client exposure'; end if;
end $test$;
select 'passed' as code_alerts;
rollback;
