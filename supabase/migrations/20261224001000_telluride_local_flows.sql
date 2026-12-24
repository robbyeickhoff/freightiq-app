-- Owner review groups 6 and 2. Pilot activation follows phone validation.
insert into public.route_learning_zone_flows
  (id, entry_bounds, zone_groups, max_extra_seconds, explanation)
values ('downtown-telluride-west-entry', array[3793,-10788,3796,-10782],
  '[["Zone 1 South"],["Zone 2 East"],["Zone 3 Central / North"]]',
  120, 'Work the south side of Telluride heading east, then serve central and north stops on the way out.'),
  ('mountain-village-inbound', array[3790,-10790,3795,-10787],
  '[["Ophir"],["Ski Ranch South"],["Ski Ranch North"],["Mountain Village West"],["Benchmark"],["San Joaquin"],["Mountain Village East"],["Mountain Village North"]]',
  120, 'Work inbound toward the Village Core, then serve the north side on the way out.');
