create or replace function learn_counts.increment(p_lesson text, p_player text, p_point integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  last_screen integer := case p_lesson
    when 'setting-up-freightiq' then 24 when 'using-map-tools' then 12
    when 'create-stop' then 14 when 'build-route' then 19
    when 'import-manifest' then 15 when 'smart-sequence' then 16
    when 'smart-sequence-2' then 21 when 'navigate-route' then 17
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
