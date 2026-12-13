begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

insert into auth.users (id, email, created_at, updated_at)
values ('71000000-0000-4000-8000-000000000001','normalized-search@example.test',now(),now());

insert into public.profiles (id, username)
values ('71000000-0000-4000-8000-000000000001','Normalized Search Tester');

insert into public.mfi_stops
  (id,name,address,lat,lng,user_id,city,state_code,country_code,moderation_status)
values
  ('normalized-search-hospital','St. Mary''s Hospital and Regional Medical Center','2635 N 7th St, Grand Junction, CO 81501',39.0900,-108.5700,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('normalized-search-machine','Northwest Machine Works Inc','2318 Grand Park Dr, Grand Junction, CO 81505',39.1000,-108.5600,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('normalized-search-market','1150 West Market Street','1150 West Market Street, Meeker, CO 81641',40.0400,-107.9100,'71000000-0000-4000-8000-000000000001','Meeker','CO','US','visible'),
  ('normalized-search-hyphen','Smith-Jones Freight / Receiving','10 Test Rd, Grand Junction, CO',39.0800,-108.5800,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('normalized-search-hidden','St. Mary''s Hidden Test','11 Test Rd, Grand Junction, CO',39.0800,-108.5800,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','hidden'),
  ('normalized-search-accent','Café del Sol','12 Test Rd, Grand Junction, CO',39.0800,-108.5800,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible');

insert into public.mfi_stops
  (id,name,address,lat,lng,user_id,city,state_code,country_code,moderation_status)
values
  ('house-search-ranch','Ranch Search Fixture','7419 Last Dollar Rd',38.0,-107.9,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('house-search-exact','Exact Search Fixture','741 Sample Rd',37.99,-107.9,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('house-search-substring','Substring Search Fixture','17419 Sample Rd',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('house-search-hidden-number','Hidden Search Fixture','7410 Sample Rd',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','hidden'),
  ('house-search-near','Near Search Fixture','7418 Sample Rd',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible');

insert into public.mfi_stops
  (id,name,address,lat,lng,user_id,city,state_code,country_code,moderation_status)
values
  ('apostrophe-far','Tom''s Electric Motor and Pump Service','1128 N Townsend Ave',38.48,-107.87,'71000000-0000-4000-8000-000000000001','Montrose','CO','US','visible'),
  ('apostrophe-near','Tomlinson Electric','18 Sample Rd',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('apostrophe-fragment','Custom Service','19 Sample Rd',38.48,-107.87,'71000000-0000-4000-8000-000000000001','Montrose','CO','US','visible');

select ok(
  exists (select 1 from public.search_mfi_stops('Tom',39.09,-108.57,5000,10) where id='apostrophe-far'),
  'three-letter name prefixes find the saved stop beyond the nearby radius'
);
select ok(
  not exists (select 1 from public.search_mfi_stops('Tom',39.09,-108.57,5000,10) where id='apostrophe-fragment'),
  'three-letter distant matching does not include mid-name fragments'
);
select ok(
  not exists (select 1 from public.search_mfi_stops('To',39.09,-108.57,5000,10) where id='apostrophe-far'),
  'two-letter business names stay local'
);
select is(
  (select name from public.search_mfi_stops('Toms',39.09,-108.57,5000,10) where id='apostrophe-far'),
  'Tom''s Electric Motor and Pump Service',
  'omitting the apostrophe matches without changing the displayed business name'
);
select is(
  (select id from public.search_mfi_stops('Tom’s',39.09,-108.57,5000,10) limit 1),
  'apostrophe-far',
  'a curly apostrophe matches a saved straight apostrophe'
);

select is(
  (select id from public.search_mfi_stops('st m',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hospital',
  'punctuation-normalized name prefix ranks the hospital first'
);
select is(
  (select id from public.search_mfi_stops('St',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hospital',
  'two-letter name prefix ranks the hospital first'
);
select is(
  (select id from public.search_mfi_stops('St.',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hospital',
  'two-letter abbreviation with punctuation ranks the hospital first'
);
select is(
  (select count(*) from public.search_mfi_stops('St',39.09,-108.57,250000,10) where id in ('normalized-search-machine','normalized-search-market')),
  0::bigint,
  'two-letter search does not use broad fragment or address matching'
);
select is(
  (select id from public.search_mfi_stops('st. m',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hospital',
  'punctuated query ranks the hospital first'
);
select is(
  (select id from public.search_mfi_stops('St Mary',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hospital',
  'unpunctuated full prefix ranks the hospital first'
);
select is(
  (select id from public.search_mfi_stops('St. Mary''s',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hospital',
  'apostrophe query ranks the hospital first'
);
select is(
  (select match_tier from public.search_mfi_stops('st m',39.09,-108.57,50000,10) where id='normalized-search-hospital'),
  4,
  'normalized hospital match is a name prefix'
);
select is(
  (select match_tier from public.search_mfi_stops('st m',39.09,-108.57,50000,10) where id='normalized-search-machine'),
  3,
  'incidental machine-name fragment ranks below the prefix'
);
select is(
  (select match_tier from public.search_mfi_stops('st m',39.09,-108.57,250000,10) where id='normalized-search-market'),
  3,
  'incidental market-name fragment ranks below the hospital prefix'
);
select is(
  (select id from public.search_mfi_stops('smith j',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hyphen',
  'hyphenated names match an unpunctuated query'
);
select is(
  (select id from public.search_mfi_stops('freight receiving',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hyphen',
  'slash-separated names match a space-separated query'
);
select is(
  (select id from public.search_mfi_stops('smith   jones',39.09,-108.57,50000,10) limit 1),
  'normalized-search-hyphen',
  'repeated query spaces collapse to the same match'
);
select is(
  (select name from public.search_mfi_stops('st m',39.09,-108.57,50000,10) where id='normalized-search-hospital'),
  'St. Mary''s Hospital and Regional Medical Center',
  'search normalization does not change the displayed name'
);
select is(
  (select id from public.search_mfi_stops('café d',39.09,-108.57,50000,10) limit 1),
  'normalized-search-accent',
  'normalization preserves accented letters'
);
select throws_ok(
  $$select * from public.search_mfi_stops('S.',39.09,-108.57,50000,10)$$,
  '22023',
  'Search text must contain at least two characters.',
  'one-letter queries remain invalid after punctuation normalization'
);

-- Search from Grand Junction. Nearby warehouses match only part of the query.
insert into public.mfi_stops
  (id,name,address,lat,lng,user_id,city,state_code,country_code,moderation_status)
values
  ('words-telluride','Telluride Ski & Golf Warehouse','110 Prospect Creek Dr',37.93,-107.88,'71000000-0000-4000-8000-000000000001','Telluride','CO','US','visible'),
  ('words-near','CMU Warehouse','1260 Kennedy Ave',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('words-near-carpet','Abbey Carpet Warehouse','760 Belford Ave',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible'),
  ('words-mid','HotelTell Alpine Ski','99 Main St',37.93,-107.88,'71000000-0000-4000-8000-000000000001','Telluride','CO','US','visible'),
  ('words-hidden','Telluride Hidden Ski Warehouse','98 Main St',37.93,-107.88,'71000000-0000-4000-8000-000000000001','Telluride','CO','US','hidden');

select is(
  (select r.id from public.search_mfi_stops(q,39.09,-108.57,25000,10) r limit 1),
  'words-telluride',
  'distant business name ranks first for ' || q
) from unnest(array['Telluride Warehouse','Tell Ski','Tell Ware','Ski Golf',
                    'Telluride Golf','Golf Warehouse','  TELL,   ski & ware  ','Warehouse Tell']) q;

select ok(
  not exists (select 1 from public.search_mfi_stops('tell ski',39.09,-108.57,25000,10) where id='words-mid'),
  'a fragment inside a word cannot supply a missing name prefix'
);
select ok(
  not exists (select 1 from public.search_mfi_stops('tell ski lumber',39.09,-108.57,25000,10) where id='words-telluride'),
  'all terms are required for the new distant match'
);
select is(
  (select id from public.search_mfi_stops('Telluride Warehouse',37.93,-107.88,25000,1) limit 1),
  'words-telluride',
  'the same business is found inside the search radius'
);

-- A complete phrase still beats a partial name, even when farther away.
insert into public.mfi_stops
  (id,name,address,lat,lng,user_id,city,state_code,country_code,moderation_status)
values
  ('words-exact','Summit Freight','101 Main St',37.93,-107.88,'71000000-0000-4000-8000-000000000001','Telluride','CO','US','visible'),
  ('words-prefix','Summit Freight Depot','102 Main St',37.93,-107.88,'71000000-0000-4000-8000-000000000001','Telluride','CO','US','visible'),
  ('words-split','Summit West Freight','103 Main St',39.09,-108.57,'71000000-0000-4000-8000-000000000001','Grand Junction','CO','US','visible');

select is(
  array(select id from public.search_mfi_stops('summit freight',39.09,-108.57,25000,3)),
  array['words-exact','words-prefix','words-split'],
  'exact and uninterrupted prefix matches rank ahead of skipped words'
);
select is(
  (select count(*) from public.search_mfi_stops('summit frei',39.09,-108.57,25000,1)),
  1::bigint,
  'word matching respects the requested result limit'
);

set local role authenticated;
set local "request.jwt.claim.sub" = '71000000-0000-4000-8000-000000000001';
set local "request.method" = 'POST';
set local "request.headers" = '{}';

select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"Tom","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":5000,"p_result_limit":10}'
  )->'data'->0->>'id',
  'apostrophe-near',
  'the guarded search ranks nearby three-letter name prefixes first'
);

select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"st m","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
  )->'data'->0->>'id',
  'normalized-search-hospital',
  'guarded stop search returns the normalized hospital match first'
);
select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"St.","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
  )->'data'->0->>'id',
  'normalized-search-hospital',
  'guarded stop search accepts the two-letter abbreviation'
);
select ok(
  not jsonb_path_exists(
    public.read_freightiq_guarded_v1(
      'search_stops',
      '{"p_search_text":"St Mary","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
    )->'data',
    '$[*] ? (@.id == "normalized-search-hidden")'
  ),
  'guarded stop search still excludes hidden stops'
);
select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"741","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
  )->'data' @? '$[*] ? (@.id == "house-search-ranch")',
  true,
  'three digits find a house-number prefix beyond the map radius'
);
select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"741","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
  )->'data'->0->>'id',
  'house-search-exact',
  'exact house number outranks a closer prefix match'
);
select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"741","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
  )->'data'->1->>'id',
  'house-search-near',
  'closest visible prefix ranks ahead of distant prefixes and incidental digits'
);
select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"7419","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":50000,"p_result_limit":10}'
  )->'data'->0->>'id',
  'house-search-ranch',
  'full house number finds the distant stop without matching a longer leading number'
);
select ok(
  not has_function_privilege('authenticated','public.search_mfi_stops(text,double precision,double precision,double precision,integer)','execute'),
  'the internal search function remains unavailable directly to authenticated clients'
);
select ok(
  exists (
    select 1
    from pg_indexes
    where schemaname='public'
      and tablename='mfi_stops'
      and indexname='mfi_stops_normalized_name_prefix_idx'
  ),
  'two-letter name prefixes have a dedicated index'
);

select is(
  public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"Telluride Warehouse","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":25000,"p_result_limit":1}'
  )->'data'->0->>'id',
  'words-telluride',
  'the guarded app search ranks the strong match before applying its result cap'
);
select is(
  jsonb_path_query_array(public.read_freightiq_guarded_v1(
    'search_stops',
    '{"p_search_text":"Tell Ski","p_center_lat":39.09,"p_center_lng":-108.57,"p_radius_meters":25000,"p_result_limit":10}'
  )->'data', '$[*].id'),
  '["words-telluride"]'::jsonb,
  'the guarded app search returns the visible stop once and excludes the hidden match'
);

select * from finish();
rollback;
