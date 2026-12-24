-- Owner review group 1. The groups are road movements, not customer stops.
-- Only clients supporting driveway checks can interpret these keys.
insert into public.route_learning_zone_flows
  (id, entry_bounds, zone_groups, max_extra_seconds, explanation)
values ('gustave-daltile-north-avenue', array[3907,-10852,3907,-10851],
  '[["North Avenue eastbound"],["2930 North Avenue"],["North Avenue westbound"]]',
  120, 'Favor a left turn into the Gustave and Daltile lot and a right turn back onto North Avenue.');
