-- Owner review 4 of 7. Enable only after pilot validation.
insert into public.route_learning_zone_flows
  (id, entry_bounds, zone_groups, max_extra_seconds, explanation)
values ('ridgway-westbound', array[3797,-10778,3812,-10762],
  '[["Ouray"],["Ridgway Proper"],["Log Hill"]]',
  120, 'From Ouray, work west through Ridgway toward Dallas Divide before continuing to Telluride.');
