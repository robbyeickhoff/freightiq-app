-- Owner-only report. Adjust the date below for a different window.
-- Counts are attempts, not people. Desktop plays and finishes come from Arcade.
-- Compare adjacent mobile screens for possible drop-off, not exact individual exits.
with totals as (
  select lesson, player, point, sum(tally) as hits
  from learn_counts.daily
  where day >= (now() at time zone 'America/Denver')::date - 29
  group by lesson, player, point
)
select lesson,
  coalesce(sum(hits) filter (where player = 'desktop'), 0) as desktop_opens,
  coalesce(sum(hits) filter (where player = 'mobile' and point = 0), 0) as mobile_opens,
  coalesce(sum(hits) filter (where point = 2), 0) as mobile_starts,
  coalesce(sum(hits) filter (where point = -1), 0) as mobile_finishes,
  json_object_agg(point, hits order by point) filter (where point >= 2) as mobile_reached_screen
from totals
group by lesson
order by mobile_starts desc, desktop_opens desc, lesson;
