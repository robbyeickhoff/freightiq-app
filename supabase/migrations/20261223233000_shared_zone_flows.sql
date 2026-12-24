-- Separate from pairs so older clients never receive a partial corridor.
create table public.route_learning_zone_flows (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  entry_bounds integer[] not null check (public.route_learning_bounds_valid(entry_bounds)),
  zone_groups jsonb not null check (jsonb_typeof(zone_groups) = 'array'
    and jsonb_array_length(zone_groups) between 2 and 12),
  max_extra_seconds integer not null check (max_extra_seconds between 0 and 120),
  explanation text not null check (char_length(btrim(explanation)) between 1 and 240),
  enabled boolean not null default false
);
alter table public.route_learning_zone_flows enable row level security;
revoke all on public.route_learning_zone_flows from public, anon, authenticated;
grant select on public.route_learning_zone_flows to authenticated;
grant all on public.route_learning_zone_flows to service_role;
create policy "Members read enabled area sequences" on public.route_learning_zone_flows
  for select to authenticated using (enabled and exists (
    select 1 from public.route_learning_pilot_accounts where user_id = (select auth.uid())
  ));

-- Owner review 3 of 7. Leave disabled until entry scope, budget and phone checks pass.
insert into public.route_learning_zone_flows
  (id, entry_bounds, zone_groups, max_extra_seconds, explanation)
values ('telluride-from-placerville', array[3798,-10809,3804,-10798],
  '[["South Park","Lawson Hill / Society"],["Mountain Village"],["Downtown Telluride"]]',
  120, 'From Placerville, favor South Park and Society Drive / Lawson Hill, then Mountain Village, then downtown Telluride.');
