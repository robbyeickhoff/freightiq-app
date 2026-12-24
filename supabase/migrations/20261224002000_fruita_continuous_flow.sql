-- Owner review 5. The two groups identify Fruita and its neighboring territory.
-- The client computes the order from this trip, with no fixed zone sequence.
insert into public.route_learning_zone_flows
  (id, entry_bounds, zone_groups, max_extra_seconds, explanation)
values ('fruita-continuous-flow', array[3908,-10892,3929,-10865],
  '[["Fruita"],["West","River Road","Airport","Downtown / The Hole","East"]]',
  120, 'Keep Fruita deliveries together and favor a smooth approach to the next stop.');
