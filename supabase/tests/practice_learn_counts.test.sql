-- Local test database only. Synthetic counts roll back.
begin;
set local role anon;
select public.count_lesson_v1('create-stop','mobile',2);
select public.count_lesson_v1('create-stop','mobile',2);
select public.count_lesson_v1('create-stop','desktop',0);
do $$
begin
  begin
    perform * from learn_counts.daily;
    raise exception 'Anonymous read allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update learn_counts.daily set tally = 42;
    raise exception 'Anonymous update allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.count_lesson_v1('not-a-lesson','mobile',0);
    raise exception 'Arbitrary label allowed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.count_lesson_v1('create-stop','desktop',-1);
    raise exception 'False desktop finish allowed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.count_lesson_v1('create-stop','mobile',15);
    raise exception 'Nonexistent screen allowed';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from learn_counts.daily) <> 2 or
     (select max(tally) from learn_counts.daily) <> 2 then
    raise exception 'Unexpected aggregate rows';
  end if;
end;
$$;
rollback;
