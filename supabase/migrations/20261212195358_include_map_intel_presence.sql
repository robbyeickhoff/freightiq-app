-- Enrich only the rows already allowed by the viewport reader. Older clients
-- and offline downloads keep the original shape. Do not change guard budgets,
-- grants, or any of the other dispatch branches.
do $migration$
declare
  definition text := pg_get_functiondef('private.dispatch_freightiq_guarded_read(text,jsonb)'::regprocedure);
  original text := $old$when 'map_bounds' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.list_freightiq_stops_in_bounds_v1($old$;
  replacement text := $new$when 'map_bounds' then
      select coalesce(jsonb_agg(
        case when p_args->'p_include_intel' = 'true'::jsonb then
          to_jsonb(r) || jsonb_build_object('pin_status', (
            -- Correlate only to bounded stops. Use the same visibility and
            -- net votes as get_freightiq_stop_stats_v1, without report details.
            select case
              when sum(v.vote_value) >= 2 then 'upvoted'
              when count(report.id) > 0 or exists (
                select 1 from public.mfi_stops s
                where s.id = r.id and s.entrance_lat is not null and s.entrance_lng is not null
              ) then 'intel'
              else 'empty'
            end
            from public.mfi_reports report
            left join public.mfi_report_votes v on v.report_id = report.id
            where report.stop_id = r.id and report.moderation_status = 'visible'
              and not private.is_contributor_restricted(report.user_id)
              and not exists (
                select 1 from public.blocked_contributors b
                where b.blocking_user_id = (select auth.uid())
                  and b.blocked_user_id = report.user_id
              )
          ))
        else to_jsonb(r) end
      ),'[]') into v_result from public.list_freightiq_stops_in_bounds_v1($new$;
begin
  if length(definition) - length(replace(definition,original,'')) <> length(original) then
    raise exception 'Unexpected map_bounds dispatcher definition. Review before changing it.';
  end if;
  execute replace(definition,original,replacement);
end
$migration$;
