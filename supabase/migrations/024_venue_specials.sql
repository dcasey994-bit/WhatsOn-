-- 024: Food & Drink Specials — happy hours, set menus, tasting clubs…
--
-- Kept on the venue, not on the events map. One row per special:
--   every week: days + times (happy hour, Mon–Fri 17:00–19:00)
--   one date:   date + times (Valentine's dinner) — drops out once past
-- Times are London local; an end at or before the start runs past midnight.
-- Any member of the venue (Admin or Events Manager) can add, change and remove
-- them; opening and kitchen times stay Admin-only (the venues update policy).
-- Read like events: live venues for everyone, the demo account sees demo data.

create table if not exists venue_specials (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references venues(id) on delete cascade,
  kind        text not null check (kind in
                ('happy_hour','two_for_one','set_menu','bottomless_brunch','tasting_club','sunday_roast','kids_eat_free')),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  details     text check (details is null or char_length(details) <= 300),
  price       numeric(8,2) check (price is null or price >= 0),
  repeats     text not null check (repeats in ('weekly','once')),
  days        text[] not null default '{}'
                check (days <@ array['mon','tue','wed','thu','fri','sat','sun']::text[]),
  on_date     date,
  start_time  time not null,
  end_time    time not null,
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  constraint venue_specials_when check (
    (repeats = 'weekly' and cardinality(days) > 0 and on_date is null) or
    (repeats = 'once' and on_date is not null)
  ),
  constraint venue_specials_times check (start_time <> end_time)
);

create index if not exists venue_specials_venue on venue_specials(venue_id);

alter table venue_specials enable row level security;

drop policy if exists "venue_specials: read live venues or members" on venue_specials;
create policy "venue_specials: read live venues or members" on venue_specials
  for select using (exists (
    select 1 from venues v
    where v.id = venue_specials.venue_id
      and v.is_demo = viewer_is_demo()
      and (is_venue_member(v.id) or venue_is_live(v.*))
  ));

drop policy if exists "venue_specials: insert members" on venue_specials;
create policy "venue_specials: insert members" on venue_specials
  for insert with check (is_venue_member(venue_id));

drop policy if exists "venue_specials: update members" on venue_specials;
create policy "venue_specials: update members" on venue_specials
  for update using (is_venue_member(venue_id)) with check (is_venue_member(venue_id));

drop policy if exists "venue_specials: delete members" on venue_specials;
create policy "venue_specials: delete members" on venue_specials
  for delete using (is_venue_member(venue_id));

grant select on venue_specials to anon, authenticated;
grant insert, update, delete on venue_specials to authenticated;
