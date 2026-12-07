-- Run inside a disposable transaction after the three private Lab schemas.
-- This test models a read-only published catalog with sanitized fields.
create table public.routing_lab_test_shared_road_flow (
  id text primary key,
  "firstRoad" text not null,
  "secondRoad" text not null,
  "areaKey" text not null,
  direction text not null,
  "maxExtraSeconds" integer not null,
  explanation text not null
);
alter table public.routing_lab_test_shared_road_flow enable row level security;
revoke all on public.routing_lab_test_shared_road_flow from public, anon, authenticated;
grant select on public.routing_lab_test_shared_road_flow to authenticated;
create policy "Test drivers read approved guidance"
  on public.routing_lab_test_shared_road_flow for select to authenticated
  using ((select auth.uid()) is not null);

insert into public.routing_lab_test_shared_road_flow values
('approach-before-village', 'Placerville / Sawpit', 'Mountain Village', 'Telluride approach', 'inbound', 120,
 'Finish Placerville / Sawpit before Mountain Village on the inbound approach.'),
('village-before-downtown', 'Mountain Village', 'Telluride', 'Telluride approach', 'inbound', 120,
 'Finish Mountain Village before downtown Telluride on the inbound approach.');

insert into auth.users (id, email) values
('79dec001-0000-4000-8000-000000000001', 'road-flow-owner@example.test'),
('79dec001-0000-4000-8000-000000000002', 'road-flow-driver@example.test');

insert into public.routing_lab_manifest_imports (id, user_id, extraction, working_state) values
('79dec002-0000-4000-8000-000000000001', '79dec001-0000-4000-8000-000000000001', '{}', '{}'),
('79dec002-0000-4000-8000-000000000002', '79dec001-0000-4000-8000-000000000002', '{}', '{}');

insert into public.routing_lab_routes (id, user_id, manifest_import_id, source_stops, setup) values
('79dec003-0000-4000-8000-000000000001', '79dec001-0000-4000-8000-000000000001',
 '79dec002-0000-4000-8000-000000000001', '[{"id":"private-owner-stop"}]', '{}'),
('79dec003-0000-4000-8000-000000000002', '79dec001-0000-4000-8000-000000000002',
 '79dec002-0000-4000-8000-000000000002', '[{"id":"different-driver-stop"}]', '{}');

insert into public.routing_lab_manifest_lessons
(id, user_id, source_route_id, lesson_text, strength, scope_type, scope_value, category, operational_reason, impact, evidence)
values
('79dec004-0000-4000-8000-000000000001', '79dec001-0000-4000-8000-000000000001',
 '79dec003-0000-4000-8000-000000000001', 'Private source lesson', 'Preferred', 'Road',
 'Private road', 'Route flow', 'Private driver reason', 'Minor', '{}');

set local role authenticated;
set local "request.jwt.claim.sub" = '79dec001-0000-4000-8000-000000000001';
do $$
begin
  if (select count(*) from public.routing_lab_routes) <> 1
    or (select count(*) from public.routing_lab_manifest_lessons) <> 1
  then raise exception 'Owner route and lesson must remain visible to the owner'; end if;
end
$$;

set local "request.jwt.claim.sub" = '79dec001-0000-4000-8000-000000000002';
do $$
begin
  if (select count(*) from public.routing_lab_routes) <> 1
    or exists (select 1 from public.routing_lab_routes where source_stops @> '[{"id":"private-owner-stop"}]')
    or (select count(*) from public.routing_lab_manifest_imports) <> 1
    or exists (select 1 from public.routing_lab_manifest_lessons)
  then raise exception 'Second driver must see only their own route and import'; end if;
  if (select count(*) from public.routing_lab_test_shared_road_flow) <> 2
    or has_table_privilege(current_user, 'public.routing_lab_test_shared_road_flow', 'INSERT, UPDATE, DELETE')
    or has_table_privilege('anon', 'public.routing_lab_test_shared_road_flow', 'SELECT')
  then raise exception 'Expected two shared read-only preferences and no anonymous access'; end if;
end
$$;

select jsonb_agg(to_jsonb(rule) order by id) from public.routing_lab_test_shared_road_flow rule;
rollback;
