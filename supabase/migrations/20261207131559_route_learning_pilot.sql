create table public.route_learning_pilot_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.route_learning_reports (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  report_key text not null check (char_length(report_key) between 1 and 180),
  reason text not null check (reason in ('pickup-space', 'road-flow', 'next-stop-setup', 'right-turn', 'trailer-access', 'time-constraint', 'pickup', 'customer-specific', 'vehicle-positioning', 'other')),
  additional_reasons text[] not null default '{}' check (cardinality(additional_reasons) <= 9
    and array_position(additional_reasons, null) is null and not reason = any(additional_reasons)
    and additional_reasons <@ array['pickup-space', 'road-flow', 'next-stop-setup', 'right-turn', 'trailer-access', 'time-constraint', 'pickup', 'customer-specific', 'vehicle-positioning', 'other']::text[]),
  before_cells integer[] not null check (cardinality(before_cells) between 6 and 50 and cardinality(before_cells) % 2 = 0
    and array_ndims(before_cells) = 1 and array_lower(before_cells, 1) = 1 and array_position(before_cells, null) is null),
  after_cells integer[] not null check (cardinality(after_cells) = cardinality(before_cells)
    and array_ndims(after_cells) = 1 and array_lower(after_cells, 1) = 1 and array_position(after_cells, null) is null
    and after_cells <> before_cells),
  submitted_at timestamptz not null default now(),
  reviewed_scope text,
  primary key (user_id, report_key)
);

create function public.route_learning_bounds_valid(bounds integer[])
returns boolean language sql immutable strict set search_path = ''
as $$
  select coalesce(array_ndims(bounds) = 1 and array_lower(bounds, 1) = 1 and cardinality(bounds) = 4
    and bounds[1] between -9000 and 9000 and bounds[3] between bounds[1] and 9000
    and bounds[2] between -18000 and 18000 and bounds[4] between bounds[2] and 18000
    and bounds[3] - bounds[1] <= 200 and bounds[4] - bounds[2] <= 200, false)
$$;

create table public.route_learning_preferences (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  entry_bounds integer[] not null check (public.route_learning_bounds_valid(entry_bounds)),
  first_bounds integer[] not null check (public.route_learning_bounds_valid(first_bounds)),
  second_bounds integer[] not null check (public.route_learning_bounds_valid(second_bounds)),
  max_extra_seconds integer not null check (max_extra_seconds between 0 and 120),
  explanation text not null check (char_length(explanation) between 1 and 240),
  enabled boolean not null default false,
  check (first_bounds[3] < second_bounds[1] or second_bounds[3] < first_bounds[1]
    or first_bounds[4] < second_bounds[2] or second_bounds[4] < first_bounds[2])
);

alter table public.route_learning_pilot_accounts enable row level security;
alter table public.route_learning_reports enable row level security;
alter table public.route_learning_preferences enable row level security;
revoke all on public.route_learning_pilot_accounts, public.route_learning_reports, public.route_learning_preferences
  from public, anon, authenticated;
grant select on public.route_learning_pilot_accounts, public.route_learning_reports, public.route_learning_preferences to authenticated;
grant insert (report_key, reason, additional_reasons, before_cells, after_cells) on public.route_learning_reports to authenticated;
grant all on public.route_learning_pilot_accounts, public.route_learning_reports, public.route_learning_preferences to service_role;

create policy "Read own learning membership" on public.route_learning_pilot_accounts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Read own learning reports" on public.route_learning_reports for select to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.route_learning_pilot_accounts));
create policy "Submit own learning reports" on public.route_learning_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.route_learning_pilot_accounts));
create policy "Members read approved guidance" on public.route_learning_preferences for select to authenticated
  using (enabled and exists (select 1 from public.route_learning_pilot_accounts));

create function public.route_learning_area_order(cells integer[], first_area integer[], second_area integer[])
returns integer language sql immutable strict set search_path = ''
as $$
  with stops as (
    select i, cells[i] between first_area[1] and first_area[3]
      and cells[i+1] between first_area[2] and first_area[4] as in_first,
      cells[i] between second_area[1] and second_area[3]
      and cells[i+1] between second_area[2] and second_area[4] as in_second
    from generate_series(1, cardinality(cells), 2) as stop(i)
  )
  select case
    when max(i) filter (where in_first) < min(i) filter (where in_second) then 1
    when max(i) filter (where in_second) < min(i) filter (where in_first) then -1
    else 0 end
  from stops
$$;

-- Scope is explicitly reviewed. An opposing reviewed move disables the guidance.
create function public.review_route_learning_report(
  p_user_id uuid, p_report_key text, p_scope_id text,
  p_entry integer[], p_first integer[], p_second integer[],
  p_max_extra_seconds integer, p_explanation text
) returns boolean language plpgsql set search_path = ''
as $$
declare
  report public.route_learning_reports%rowtype;
  scope public.route_learning_preferences%rowtype;
  can_publish boolean;
begin
  lock table public.route_learning_reports in share row exclusive mode;
  select * into report from public.route_learning_reports
    where user_id = p_user_id and report_key = p_report_key;
  if not found or (report.reviewed_scope is not null and report.reviewed_scope <> p_scope_id) then
    raise exception 'Report unavailable for this scope';
  end if;
  if not coalesce(
    report.before_cells[1] between p_entry[1] and p_entry[3] and
    report.before_cells[2] between p_entry[2] and p_entry[4] and
    report.before_cells[1:2] = report.after_cells[1:2], false
  ) then raise exception 'Report direction does not match scope'; end if;

  if array(select report.before_cells[i:i+1]::text from generate_series(1, cardinality(report.before_cells), 2) as n(i) order by 1)
    <> array(select report.after_cells[i:i+1]::text from generate_series(1, cardinality(report.after_cells), 2) as n(i) order by 1)
  then raise exception 'Report changed the stop set'; end if;
  if public.route_learning_area_order(report.after_cells, p_first, p_second) = 0 or
    public.route_learning_area_order(report.before_cells, p_first, p_second) =
      public.route_learning_area_order(report.after_cells, p_first, p_second)
  then raise exception 'Report does not demonstrate a change for this scope'; end if;

  insert into public.route_learning_preferences (id, entry_bounds, first_bounds, second_bounds, max_extra_seconds, explanation)
    values (p_scope_id, p_entry, p_first, p_second, p_max_extra_seconds, p_explanation)
    on conflict (id) do nothing;
  select * into scope from public.route_learning_preferences where id = p_scope_id;
  if scope.entry_bounds <> p_entry or scope.first_bounds <> p_first or scope.second_bounds <> p_second or
    scope.max_extra_seconds <> p_max_extra_seconds or scope.explanation <> p_explanation
  then raise exception 'Scope differs from the existing review'; end if;
  update public.route_learning_reports set reviewed_scope = p_scope_id
    where user_id = p_user_id and report_key = p_report_key;

  select exists(select 1 from public.route_learning_reports
      where reviewed_scope = p_scope_id and public.route_learning_area_order(after_cells, p_first, p_second) = 1)
    and not exists(select 1 from public.route_learning_reports
      where reviewed_scope = p_scope_id and public.route_learning_area_order(after_cells, p_first, p_second) = -1)
    into can_publish;
  update public.route_learning_preferences set enabled = can_publish where id = p_scope_id;
  return can_publish;
end;
$$;

revoke all on function public.review_route_learning_report(uuid, text, text, integer[], integer[], integer[], integer, text)
  from public, anon, authenticated;
grant execute on function public.review_route_learning_report(uuid, text, text, integer[], integer[], integer[], integer, text)
  to service_role;
