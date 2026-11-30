-- WhatsOn? — Venues are checked by WhatsOn? staff before they go live; no
-- payments during launch.
--
-- STAFF
--   staff: who works for WhatsOn?, as 'owner' (everything, including adding
--   and removing staff) or 'reviewer' (approve / reject venues). Nobody can
--   read or write the table directly; everything goes through the staff_*
--   functions below, which check the caller is staff AND signed in with a
--   second factor (aal2 — an authenticator-app code), so a stolen password
--   alone gets nowhere. Every staff action is written to staff_audit_log.
--
-- REVIEW
--   venues.review_status: 'pending' → 'approved' | 'rejected'. A venue is on
--   the map only once approved. Its team can still see it and add events in
--   the meantime; the events appear when it is approved. Review fields are
--   server-only, like the billing ones: the app cannot set them.
--
-- LAUNCH: NO PAYMENTS
--   New venues get subscription_status 'free'. Stripe code stays in place,
--   switched off; existing subscriptions (The Crown) keep running.
--
-- Safe to re-run.

-- ── Staff ────────────────────────────────────────────────────────────────────
create table if not exists staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('owner', 'reviewer')),
  added_by   uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table staff enable row level security;
revoke all on staff from anon, authenticated;

create table if not exists staff_audit_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  actor      uuid references auth.users(id) on delete set null,
  action     text not null,          -- approve | reject | add_staff | remove_staff | change_role
  venue_id   uuid,
  venue_name text,
  target     text,                   -- email of a staff member added/removed
  note       text
);
alter table staff_audit_log enable row level security;
revoke all on staff_audit_log from anon, authenticated;

-- The caller's staff role, or null. Safe to expose: it only ever answers
-- about the caller. The app uses it to decide whether to show the Admin link;
-- nothing is trusted on the strength of it.
create or replace function my_staff_role()
returns text language sql security definer stable set search_path = public as $$
  select role from public.staff where user_id = auth.uid()
$$;
revoke execute on function my_staff_role() from public, anon;
grant  execute on function my_staff_role() to authenticated;

-- Used by RLS policies: no second factor needed to *see* pending venues on
-- the venue's own pages, only to act on them.
create or replace function is_staff()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid())
$$;
revoke execute on function is_staff() from public;
-- anon too: the venue read policy calls it for logged-out visitors (it
-- answers false for them).
grant  execute on function is_staff() to anon, authenticated;

-- The gate on every staff action: staff, of at least `min_role`, and signed
-- in with a second factor in this session.
create or replace function require_staff(min_role text default 'reviewer')
returns text language plpgsql security definer stable set search_path = public as $$
declare r text;
begin
  select role into r from public.staff where user_id = auth.uid();
  if r is null then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  if min_role = 'owner' and r <> 'owner' then
    raise exception 'Only the owner can do that' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'Two-step sign-in required' using errcode = 'P0010';
  end if;
  return r;
end $$;
revoke execute on function require_staff(text) from public, anon, authenticated;

-- ── Venue review fields ─────────────────────────────────────────────────────
alter table venues add column if not exists review_status  text not null default 'approved';
alter table venues add column if not exists reviewed_by    uuid references auth.users(id) on delete set null;
alter table venues add column if not exists reviewed_at    timestamptz;
alter table venues add column if not exists review_note    text;
alter table venues add column if not exists submitter_role text;
alter table venues drop constraint if exists venues_review_status_check;
alter table venues add  constraint venues_review_status_check
  check (review_status in ('pending', 'approved', 'rejected'));
alter table venues drop constraint if exists venues_submitter_role_check;
alter table venues add  constraint venues_submitter_role_check
  check (submitter_role is null or submitter_role in ('owner', 'manager', 'staff', 'promoter', 'other'));

-- Launch: free venues. 'pending' (card needed) stays valid for when payments return.
alter table venues drop constraint if exists venues_subscription_status_check;
alter table venues add  constraint venues_subscription_status_check
  check (subscription_status in ('free', 'pending', 'trialing', 'active', 'archived'));

-- Everything already listed was effectively approved; pending-payment venues
-- from the brief card-first period become free and go to review.
update venues set subscription_status = 'free', review_status = 'pending'
 where subscription_status = 'pending';

-- Billing and review columns are server-only (extends migration 014/017).
create or replace function protect_venue_billing()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.stripe_customer_id     := null;
    new.stripe_subscription_id := null;
    new.reviewed_by            := null;
    new.reviewed_at            := null;
    new.review_note            := null;
    if public.viewer_is_demo() then
      -- Sample venues: live straight away (app reviewers use these).
      new.subscription_status := 'trialing';
      new.trial_ends_at       := now() + interval '12 months';
      new.review_status       := 'approved';
    else
      -- Launch: free, and checked by staff before going on the map.
      new.subscription_status := 'free';
      new.trial_ends_at       := null;
      new.review_status       := 'pending';
    end if;
  else
    new.subscription_status    := old.subscription_status;
    new.trial_ends_at          := old.trial_ends_at;
    new.stripe_customer_id     := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.is_demo                := old.is_demo;
    new.user_id                := old.user_id;
    new.review_status          := old.review_status;
    new.reviewed_by            := old.reviewed_by;
    new.reviewed_at            := old.reviewed_at;
    new.review_note            := old.review_note;
  end if;
  return new;
end $$;
revoke execute on function protect_venue_billing() from public, anon, authenticated;

-- Is this venue on the map? One definition, used by the policies below.
create or replace function venue_is_live(v public.venues)
returns boolean language sql stable set search_path = public as $$
  select v.review_status = 'approved' and (
    v.subscription_status in ('free', 'active')
    or (v.subscription_status = 'trialing' and v.trial_ends_at > now())
  )
$$;

-- Venues: the public sees approved ones; a venue's team and staff see theirs.
drop policy if exists "venues: read visible" on venues;
create policy "venues: read visible" on venues for select using (
  is_demo = viewer_is_demo()
  and (review_status = 'approved' or is_venue_member(id) or is_staff())
);

-- Events: only from live venues, unless you are on the venue's team.
drop policy if exists "events: read active venues or members" on events;
create policy "events: read active venues or members" on events for select using (
  exists (
    select 1 from venues v
     where v.id = venue_id
       and v.is_demo = viewer_is_demo()
       and (is_venue_member(v.id) or venue_is_live(v))
  )
);

-- ── Staff actions ───────────────────────────────────────────────────────────

-- Venues waiting for review (or recently decided), with what a reviewer
-- needs to check them — and nothing more about the person than their name,
-- email and stated role.
create or replace function staff_review_queue(include_decided boolean default false)
returns table (
  id uuid, name text, type text, address text, lat double precision, lng double precision,
  phone text, website text, instagram text, about text, cover_image_url text,
  created_at timestamptz, review_status text, review_note text, reviewed_at timestamptz,
  submitter_email text, submitter_name text, submitter_role text, event_count int
) language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff('reviewer');
  return query
  select v.id, v.name, v.type, v.address, v.lat::double precision, v.lng::double precision,
         v.phone, v.website, v.instagram, v.about, v.cover_image_url,
         v.created_at, v.review_status, v.review_note, v.reviewed_at,
         p.email,
         coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
         v.submitter_role,
         (select count(*)::int from public.events e where e.venue_id = v.id)
    from public.venues v
    left join public.profiles p on p.id = v.user_id
    left join auth.users u on u.id = v.user_id
   where not v.is_demo
     and (v.review_status = 'pending'
          or (include_decided and v.reviewed_at > now() - interval '30 days'))
   order by (v.review_status = 'pending') desc, coalesce(v.reviewed_at, v.created_at) desc;
end $$;
revoke execute on function staff_review_queue(boolean) from public, anon;
grant  execute on function staff_review_queue(boolean) to authenticated;

-- Approve or reject. Rejection needs a reason; it is shown to the venue.
-- Returns what the notification email needs.
create or replace function staff_review_venue(vid uuid, decision text, note text default null)
returns table (venue_name text, submitter_email text)
language plpgsql security definer set search_path = public as $$
declare v public.venues%rowtype;
begin
  perform public.require_staff('reviewer');
  if decision not in ('approved', 'rejected') then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
  if decision = 'rejected' and coalesce(trim(note), '') = '' then
    raise exception 'Give a reason for rejecting' using errcode = '22023';
  end if;
  select * into v from public.venues where id = vid;
  if not found then
    raise exception 'Venue not found' using errcode = 'P0002';
  end if;

  update public.venues
     set review_status = decision, reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = nullif(trim(note), '')
   where id = vid;

  insert into public.staff_audit_log (actor, action, venue_id, venue_name, note)
  values (auth.uid(), case decision when 'approved' then 'approve' else 'reject' end, vid, v.name, nullif(trim(note), ''));

  return query select v.name, (select email from public.profiles where id = v.user_id);
end $$;
revoke execute on function staff_review_venue(uuid, text, text) from public, anon;
grant  execute on function staff_review_venue(uuid, text, text) to authenticated;

-- A rejected venue's admin can send it back for review after fixing it.
create or replace function venue_resubmit(vid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_venue_admin(vid) then
    raise exception 'Only venue admins can resubmit' using errcode = '42501';
  end if;
  update public.venues set review_status = 'pending', review_note = null
   where id = vid and review_status = 'rejected';
end $$;
revoke execute on function venue_resubmit(uuid) from public, anon;
grant  execute on function venue_resubmit(uuid) to authenticated;

create or replace function staff_audit(lim int default 50)
returns table (at timestamptz, actor_email text, action text, venue_name text, target text, note text)
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff('reviewer');
  return query
  select l.at, p.email, l.action, l.venue_name, l.target, l.note
    from public.staff_audit_log l left join public.profiles p on p.id = l.actor
   order by l.at desc limit least(lim, 200);
end $$;
revoke execute on function staff_audit(int) from public, anon;
grant  execute on function staff_audit(int) to authenticated;

-- ── Managing staff (owner only) ─────────────────────────────────────────────
create or replace function staff_list()
returns table (user_id uuid, email text, role text, created_at timestamptz, has_two_step boolean)
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_staff('owner');
  return query
  select s.user_id, p.email, s.role, s.created_at,
         exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified')
    from public.staff s left join public.profiles p on p.id = s.user_id
   order by s.created_at;
end $$;
revoke execute on function staff_list() from public, anon;
grant  execute on function staff_list() to authenticated;

create or replace function staff_add(member_email text, member_role text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  perform public.require_staff('owner');
  if member_role not in ('owner', 'reviewer') then
    raise exception 'Unknown role' using errcode = '22023';
  end if;
  select id into uid from public.profiles where email = lower(trim(member_email));
  if uid is null then
    raise exception 'No WhatsOn? account with that email' using errcode = 'P0002';
  end if;
  insert into public.staff (user_id, role, added_by) values (uid, member_role, auth.uid())
  on conflict (user_id) do update set role = excluded.role;
  insert into public.staff_audit_log (actor, action, target, note)
  values (auth.uid(), 'add_staff', lower(trim(member_email)), member_role);
end $$;
revoke execute on function staff_add(text, text) from public, anon;
grant  execute on function staff_add(text, text) to authenticated;

create or replace function staff_remove(member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare who text;
begin
  perform public.require_staff('owner');
  if member = auth.uid() then
    raise exception 'You cannot remove yourself' using errcode = '22023';
  end if;
  select email into who from public.profiles where id = member;
  delete from public.staff where user_id = member;
  insert into public.staff_audit_log (actor, action, target)
  values (auth.uid(), 'remove_staff', who);
end $$;
revoke execute on function staff_remove(uuid) from public, anon;
grant  execute on function staff_remove(uuid) to authenticated;

-- ── The first owner ─────────────────────────────────────────────────────────
insert into staff (user_id, role)
select id, 'owner' from profiles where email = 'dcasey994@gmail.com'
on conflict (user_id) do nothing;
