-- WhatsOn? — Saves and "going" never reached the database; venues can be deleted.
--
-- 1. saved_events.event_id and going_events.event_id were INTEGER in the live
--    database (left from when events were numbered sample data), while every
--    real event id is a uuid. Every save and every "going" since events moved
--    into the database failed to write: saves only lived on the device that
--    made them, "N going" never counted anyone else, and
--    get_venue_event_stats() errored comparing integer to text. The ten rows
--    left point at sample events that no longer exist, so they are dropped and
--    the columns become uuids with a real foreign key — deleting an event now
--    deletes its saves and goings with it.
--
-- 2. delete_venue(): admins delete a venue (its events, team, saves and
--    goings go with it). Refused while the venue has a live Stripe
--    subscription: deleting the row would not stop the billing, so the
--    subscription is cancelled first, from Manage subscription on the website.
--
-- Safe to re-run.

-- ── 1. Saves and going: uuid, tied to events ─────────────────────────────────
drop view if exists going_counts;

delete from saved_events where event_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
delete from going_events where event_id::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

alter table saved_events alter column event_id type uuid using event_id::text::uuid;
alter table going_events alter column event_id type uuid using event_id::text::uuid;

-- Any left pointing at an event that has gone would block the foreign key.
delete from saved_events s where not exists (select 1 from events e where e.id = s.event_id);
delete from going_events g where not exists (select 1 from events e where e.id = g.event_id);

alter table saved_events drop constraint if exists saved_events_event_id_fkey;
alter table saved_events add constraint saved_events_event_id_fkey
  foreign key (event_id) references events(id) on delete cascade;
alter table going_events drop constraint if exists going_events_event_id_fkey;
alter table going_events add constraint going_events_event_id_fkey
  foreign key (event_id) references events(id) on delete cascade;

-- Public "N going" — as before, owned by postgres so it can count everyone's
-- rows while the rows themselves stay private.
create view going_counts as
  select event_id, count(*)::int as count
  from going_events
  group by event_id;
grant select on going_counts to anon, authenticated;

create or replace function get_venue_event_stats(vid uuid)
returns table (event_id uuid, views integer, saves integer, going integer)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_venue_member(vid) then
    raise exception 'Only the venue''s team can see its numbers' using errcode = '42501';
  end if;

  return query
  select e.id,
         coalesce(vc.views, 0),
         (select count(*)::int from public.saved_events s where s.event_id = e.id),
         (select count(*)::int from public.going_events g where g.event_id = e.id)
    from public.events e
    left join public.event_view_counts vc on vc.event_id = e.id
   where e.venue_id = vid;
end $$;

revoke execute on function get_venue_event_stats(uuid) from public, anon;
grant  execute on function get_venue_event_stats(uuid) to authenticated;

-- ── 2. Deleting a venue ──────────────────────────────────────────────────────
create or replace function delete_venue(vid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v public.venues%rowtype;
begin
  select * into v from public.venues where id = vid;
  if not found then
    raise exception 'Venue not found' using errcode = 'P0002';
  end if;
  if not public.is_venue_admin(vid) then
    raise exception 'Only venue admins can delete a venue' using errcode = '42501';
  end if;
  if v.subscription_status = 'active' and v.stripe_subscription_id is not null then
    raise exception 'Cancel the subscription first' using errcode = 'P0003';
  end if;

  -- events, venue_members, saved_venues cascade from the venue; saves, goings
  -- and view counts cascade from the events.
  delete from public.venues where id = vid;
end $$;

revoke execute on function delete_venue(uuid) from public, anon;
grant  execute on function delete_venue(uuid) to authenticated;
