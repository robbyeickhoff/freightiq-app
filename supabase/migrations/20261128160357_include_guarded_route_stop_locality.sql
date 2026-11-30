-- Preserve bounded reads, visibility checks, guard budgets and existing function grants.
CREATE OR REPLACE FUNCTION private.dispatch_freightiq_guarded_read(p_operation text, p_args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_result jsonb;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  case p_operation
    when 'search_stops' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.search_freightiq_stops_v1(
        p_args->>'p_search_text',(p_args->>'p_center_lat')::float8,(p_args->>'p_center_lng')::float8,
        (p_args->>'p_radius_meters')::float8,coalesce((p_args->>'p_result_limit')::int,10)) r;
    when 'match_nearby' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.match_freightiq_nearby_stop_v1(
        p_args->>'p_name',p_args->>'p_address',(p_args->>'p_lat')::float8,
        (p_args->>'p_lng')::float8,(p_args->>'p_radius_meters')::float8) r;
    when 'search_cities' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.search_freightiq_cities_v1(
        p_args->>'p_search_text',coalesce((p_args->>'p_result_limit')::int,10)) r;
    when 'search_drivers' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.search_freightiq_drivers_v1(
        p_args->>'p_search_text',coalesce((p_args->>'p_result_limit')::int,10)) r;
    when 'city_collection' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.list_freightiq_city_stops_v1(
        p_args->>'p_city',p_args->>'p_state_code',p_args->>'p_country_code',
        coalesce((p_args->>'p_result_limit')::int,50),coalesce((p_args->>'p_result_offset')::int,0)) r;
    when 'driver_collection' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.list_freightiq_driver_stops_v1(
        (p_args->>'p_contributor_id')::uuid,coalesce((p_args->>'p_result_limit')::int,50),
        coalesce((p_args->>'p_result_offset')::int,0)) r;
    when 'city_page' then
      v_result:=public.list_freightiq_city_stops_v2(p_args->>'p_city',p_args->>'p_state_code',
        p_args->>'p_country_code',coalesce((p_args->>'p_result_limit')::int,100),nullif(p_args->'p_cursor','null'));
    when 'driver_page' then
      v_result:=public.list_freightiq_driver_stops_v2((p_args->>'p_contributor_id')::uuid,
        coalesce((p_args->>'p_result_limit')::int,100),nullif(p_args->'p_cursor','null'));
    when 'map_bounds' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.list_freightiq_stops_in_bounds_v1(
        (p_args->>'p_south_lat')::float8,(p_args->>'p_west_lng')::float8,(p_args->>'p_north_lat')::float8,
        (p_args->>'p_east_lng')::float8,coalesce((p_args->>'p_result_limit')::int,500)) r;
    when 'stop_detail' then
      select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('road_sections',private.list_stop_road_sections(r.id))),'[]') into v_result from public.get_freightiq_stop_v1(p_args->>'p_stop_id') r;
    when 'route_stops' then
      -- Enrich only rows already authorized by the existing bounded reader.
      select coalesce(jsonb_agg(
        to_jsonb(r) || jsonb_build_object(
          'city', s.city, 'state_code', s.state_code, 'country_code', s.country_code
        ) order by r.route_position
      ), '[]') into v_result
      from public.get_freightiq_route_stops_v1(
        array(select jsonb_array_elements_text(p_args->'p_stop_ids'))
      ) r
      join public.mfi_stops s on s.id = r.id;
    when 'stop_summaries' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.get_freightiq_stop_summaries_v1(
        array(select jsonb_array_elements_text(p_args->'p_stop_ids'))) r;
    when 'stop_reports' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.list_freightiq_stop_reports_v1(
        p_args->>'p_stop_id',coalesce((p_args->>'p_result_limit')::int,100)) r;
    when 'report_reputation' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.get_freightiq_report_reputation_v1(
        array(select jsonb_array_elements_text(p_args->'p_user_ids')::uuid)) r;
    when 'offline_snapshots' then
      v_result := private.read_offline_stop_snapshots_v1(
        array(select jsonb_array_elements_text(p_args->'p_stop_ids')));
    when 'stop_stats' then
      select coalesce(jsonb_agg(to_jsonb(r)),'[]') into v_result from public.get_freightiq_stop_stats_v1(
        array(select jsonb_array_elements_text(p_args->'p_stop_ids'))) r;
    else raise invalid_parameter_value;
  end case;
  return v_result;
end;
$function$
