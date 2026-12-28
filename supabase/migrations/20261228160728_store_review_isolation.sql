-- Bind the three existing identities once. Never infer review privileges from
-- user-editable metadata, a mailbox pattern or membership in the tester group.
create table private.store_reviewers (
  user_id uuid primary key references auth.users on delete cascade
);
insert into private.store_reviewers
select id from auth.users where email_confirmed_at is not null and email in
 ('freightiqplayreview+google@proton.me','freightiqplayreview+apple@proton.me','freightiqplayreview@proton.me');

create table private.store_review_votes (
  user_id uuid references private.store_reviewers on delete cascade,
  report_id uuid references public.mfi_reports on delete cascade,
  vote_value integer not null check (vote_value in (-1,1)),
  primary key(user_id,report_id)
);
alter table private.store_reviewers enable row level security;
alter table private.store_review_votes enable row level security;
revoke all on private.store_reviewers, private.store_review_votes from public,anon,authenticated,service_role;

create function private.is_store_reviewer(actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from private.store_reviewers where user_id=actor)
$$;
revoke all on function private.is_store_reviewer(uuid) from public,anon,authenticated,service_role;

-- Runs on server and offline writes, including restores. Keep actual removals.
create function private.isolate_review_intel() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if private.is_store_reviewer(new.user_id) then
   if new.moderation_status='visible' then new.moderation_status:='hidden'; end if;
 elsif private.is_store_reviewer(auth.uid()) then
   raise insufficient_privilege using message='Review accounts may edit only their own contributions.';
 end if;
 return new;
end $$;
revoke all on function private.isolate_review_intel() from public,anon,authenticated,service_role;
create trigger isolate_review_intel before insert or update on public.mfi_stops
 for each row execute function private.isolate_review_intel();
create trigger isolate_review_intel before insert or update on public.mfi_reports
 for each row execute function private.isolate_review_intel();

-- Preserve existing authorization, validations, limits and grants. Fail if a
-- prerequisite function has drifted instead of silently skipping a read path.
do $patch$
declare
  f regprocedure; src text; edited text; item record;
begin
 for item in select * from (values
  ('private.list_stop_road_sections(text)','where auth.uid() is not null and r.stop_id=p_stop_id',
   'where (r.creator_id=auth.uid() or not private.is_store_reviewer(r.creator_id)) and auth.uid() is not null and r.stop_id=p_stop_id'),
  ('public.set_freightiq_report_vote_v1(uuid,integer)','if p_vote_value is null then',
   'if p_vote_value is null and private.is_store_reviewer(v_user_id) then
      delete from private.store_review_votes where user_id=v_user_id and report_id=p_report_id;
      return 0;
    end if;
    if p_vote_value is null then'),
  ('public.set_freightiq_report_vote_v1(uuid,integer)','insert into public.mfi_report_votes (report_id, user_id, vote_value, updated_at)',
   'if private.is_store_reviewer(v_user_id) then
      insert into private.store_review_votes values(v_user_id,p_report_id,p_vote_value)
      on conflict(user_id,report_id) do update set vote_value=excluded.vote_value;
      return p_vote_value;
    end if;
    insert into public.mfi_report_votes (report_id, user_id, vote_value, updated_at)'),
  ('public.confirm_operations_update(uuid,text)','if exists (',
   'if private.is_store_reviewer(v_user) then return v_update.status; end if;
    if exists (')
 ) as p(signature,needle,replacement)
 loop
    f:=item.signature::regprocedure;
    src:=pg_get_functiondef(f);
    if array_length(string_to_array(src,item.needle),1)<>2 then raise exception 'Unexpected definition %',f; end if;
    execute replace(src,item.needle,item.replacement);
 end loop;
 foreach f in array array[
   'private.operations_chain_source(text,integer,integer,boolean)'::regprocedure,
   'private.operations_has_similar(text,text,text,double precision,double precision)'::regprocedure,
   'private.read_operations_active_page(text,integer,jsonb)'::regprocedure,
   'private.read_operations_scope_v2(text,integer,jsonb)'::regprocedure,
   'public.get_operations_board(text,boolean)'::regprocedure
 ] loop
    src:=pg_get_functiondef(f);
    edited:=replace(src,'u.moderation_status=''visible''',
      'u.moderation_status=''visible'' and (u.author_user_id=auth.uid() or not private.is_store_reviewer(u.author_user_id))');
    if src=edited then raise exception 'Unexpected Operations definition %',f; end if;
    execute edited;
 end loop;
end $patch$;

-- Include any reviewer writes between the original cleanup and activation.
update public.mfi_reports set moderation_status='hidden',updated_at=now()
 where user_id in (select user_id from private.store_reviewers) and moderation_status='visible';
update public.mfi_stops set moderation_status='hidden',updated_at=now()
 where user_id in (select user_id from private.store_reviewers) and moderation_status='visible';
with moved as (delete from public.mfi_report_votes where user_id in
 (select user_id from private.store_reviewers) returning user_id,report_id,vote_value)
 insert into private.store_review_votes select * from moved;
