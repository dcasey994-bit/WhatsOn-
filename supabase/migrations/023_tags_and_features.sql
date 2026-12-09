-- 023: venue features and event tags.
--
-- A fixed list, chosen by us (apps/web/src/data/tags.js holds the labels and
-- icons). Each column is a list of short codes; the database refuses any code
-- not on the list, so filters never meet a typo. Adding a tag = add it here
-- (replace the function) and in tags.js.
--
--   venues.features  — permanent things about the venue (beer garden, step-free…)
--   events.tags      — what kind of event it is (covers band, drag…), at most 5
--   events.features  — null = same as the venue (the usual case, and it follows
--                      later changes to the venue); a list = set for this event

create or replace function public.known_venue_features() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'beer_garden','dog_friendly','family_friendly','big_screens','pool_darts',
    'function_room','late_licence','sunday_roast','vegan','craft_beer',
    'cocktails','step_free','accessible_toilet'
  ]::text[]
$$;

create or replace function public.known_event_tags() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'covers','tribute','acoustic','open_mic','dj','jazz','indie_rock',
    'standup','drag','karaoke','cabaret',
    'general_quiz','music_bingo',
    'premier_league','rugby','f1','boxing','darts',
    'adults_only','family'
  ]::text[]
$$;

alter table venues add column if not exists features text[] not null default '{}';
alter table events add column if not exists tags     text[] not null default '{}';
alter table events add column if not exists features text[];

alter table venues drop constraint if exists venues_features_known;
alter table venues add constraint venues_features_known
  check (features <@ public.known_venue_features());

alter table events drop constraint if exists events_tags_known;
alter table events add constraint events_tags_known
  check (tags <@ public.known_event_tags() and cardinality(tags) <= 5);

alter table events drop constraint if exists events_features_known;
alter table events add constraint events_features_known
  check (features is null or features <@ public.known_venue_features());

-- For filtering in the database later; today the app filters on the phone.
create index if not exists venues_features_gin on venues using gin (features);
create index if not exists events_tags_gin     on events using gin (tags);
