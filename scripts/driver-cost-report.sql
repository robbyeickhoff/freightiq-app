-- Owner only. Set driver and date range below. A null driver returns separate accounts.
-- USD per million standard tokens checked Dec 28. Append new effective dates, never overwrite.
-- https://developers.openai.com/api/docs/models/gpt-5.6-terra
-- https://developers.openai.com/api/docs/models/gpt-5.4-mini
-- GPT-4.1 mini checked Dec 29, applied from the start of cost tracking.
-- https://developers.openai.com/api/docs/models/gpt-4.1-mini
with settings as (
  select null::uuid driver,(now() at time zone 'UTC')::date-29 first_day,(now() at time zone 'UTC')::date last_day
), rates(model,tier,effective,regular,hit,generated) as (
  values ('gpt-5.6-terra','default',date '2026-12-28',2.0,0.20,12.0),
         ('gpt-5.4-mini','default',date '2026-12-28',0.75,0.075,4.50),
         ('gpt-5.4-mini-2026-03-17','default',date '2026-12-28',0.75,0.075,4.50),
         ('gpt-4.1-mini','default',date '2026-12-28',0.40,0.10,1.60),
         ('gpt-4.1-mini-2025-04-14','default',date '2026-12-28',0.40,0.10,1.60)
)
-- Mapbox events measure requests and guidance starts, not invoice items.
-- Compare completed units by UTC day after the provider dashboard catches up.
-- Retries can arrive late. Never assign the project's shared tiers to a single driver.
select d.*, d.day_utc >= (now() at time zone 'UTC')::date - 1 as recent_check_provider_lag,
  case
  when d.operation not in ('extract','review_sequence','draft_sequence_rule') then 'compare provider units'
  when d.missing_usage>0 then 'missing usage'
  when price.effective is null then 'unpriced'
  else 'estimated' end as pricing,
  case when d.missing_usage=0 and d.operation in ('extract','review_sequence','draft_sequence_rule')
    then ((d.input_tokens-d.cached_tokens)*price.regular+d.cached_tokens*price.hit+
          d.output_tokens*price.generated)/1000000 end as estimated_ai_usd_before_credits
from private.cost_daily d cross join settings s
left join lateral (
  select * from rates r where r.model=d.model and r.tier=d.tier and r.effective<=d.day_utc
  order by effective desc limit 1
) price on true
where (s.driver is null or d.user_id=s.driver) and d.day_utc between s.first_day and s.last_day
order by d.day_utc,d.user_id,d.platform,d.build,d.operation;
