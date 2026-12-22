-- Unexposed schema. The only API operation adds one to a fixed daily bucket.
create schema learn_counts;
revoke all on schema learn_counts from public, anon, authenticated, service_role;
grant usage on schema learn_counts to anon;

create table learn_counts.daily (
  day date not null,
  lesson text not null,
  player text not null check (player in ('mobile','desktop')),
  point smallint not null,
  tally bigint not null default 1 check (tally > 0),
  primary key (day, lesson, player, point)
);
alter table learn_counts.daily enable row level security;
revoke all on learn_counts.daily from public, anon, authenticated, service_role;

create function learn_counts.increment(p_lesson text, p_player text, p_point integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  last_screen integer := case p_lesson
    when 'setting-up-freightiq' then 24 when 'using-map-tools' then 12
    when 'create-stop' then 14 when 'build-route' then 19
    when 'import-manifest' then 15 when 'smart-sequence' then 16
    when 'smart-sequence-2' then 18 when 'navigate-route' then 17
    when 'additional-intel' then 21 when 'locked-personal-intel' then 8
    when 'offline-stop-access' then 14 when 'operations-board' then 16
    when 'driving-alerts' then 7 when 'restricted-road' then 11
  end;
begin
  if last_screen is null or p_player is null or p_player not in ('mobile','desktop')
     or p_point is null or not (p_point = 0 or (p_player = 'mobile'
       and (p_point = -1 or p_point between 2 and last_screen))) then
    raise exception 'Invalid lesson counter' using errcode = '22023';
  end if;
  insert into learn_counts.daily as d (day, lesson, player, point)
  values ((statement_timestamp() at time zone 'America/Denver')::date,
          p_lesson, p_player, p_point)
  on conflict (day, lesson, player, point)
  do update set tally = d.tally + 1;
end;
$$;
revoke all on function learn_counts.increment(text,text,integer) from public, anon, authenticated, service_role;
grant execute on function learn_counts.increment(text,text,integer) to anon;

create function public.count_lesson_v1(p_lesson text, p_player text, p_point integer)
returns void language sql security invoker set search_path = '' as $$
  select learn_counts.increment(p_lesson, p_player, p_point);
$$;
revoke all on function public.count_lesson_v1(text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.count_lesson_v1(text,text,integer) to anon;
