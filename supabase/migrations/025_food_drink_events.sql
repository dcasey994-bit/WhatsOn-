-- 025: Food & Drink events.
--
-- A fifth event category, 'food' (Food & Drink): hosted occasions people go
-- to — tastings, supper clubs, meet the brewer, cooking classes, pop-ups,
-- festivals, pairing dinners. events.category has no check, so the category
-- needs nothing here; its tags join the allowed list.
--
-- Regular deals stay venue specials (024). "Tasting club" moves from there to
-- here, as an event tag, so the two don't overlap.

create or replace function public.known_event_tags() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'covers','tribute','acoustic','open_mic','dj','jazz','indie_rock',
    'standup','drag','karaoke','cabaret',
    'general_quiz','music_bingo',
    'premier_league','rugby','f1','boxing','darts',
    'tasting','supper_club','meet_brewer','cooking_class','food_popup','food_festival','pairing_dinner',
    'adults_only','family'
  ]::text[]
$$;

delete from venue_specials where kind = 'tasting_club';

alter table venue_specials drop constraint if exists venue_specials_kind_check;
alter table venue_specials add constraint venue_specials_kind_check check (kind in
  ('happy_hour','two_for_one','set_menu','bottomless_brunch','sunday_roast','kids_eat_free'));
