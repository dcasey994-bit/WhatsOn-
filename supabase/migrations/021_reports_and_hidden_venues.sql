-- 021: Reporting events and venues, and hiding a venue (the "block").
--
-- Both stores require apps with user-generated content to let people report
-- it and block whoever posted it (Apple 1.2, Google Play UGC policy). Here the
-- content is venues' events, so:
--   • reports   — sent through the `report` Netlify function, which inserts
--                 *as the signed-in user* (so these rules apply) and emails
--                 hello@. Only staff can read them, via staff_reports().
--   • hidden_venues — a person's own list of venues whose events they never
--                 want to see. Filtered out in the app; follows the account.

-- ── Reports ─────────────────────────────────────────────────────────────────

create table if not exists reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email       text,
  -- What was reported. An event report also records its venue; a venue
  -- report has no event. Names are copied so the report still makes sense if
  -- the venue deletes the event.
  event_id    uuid references events(id) on delete set null,
  venue_id    uuid references venues(id) on delete set null,
  event_name  text,
  venue_name  text,
  reason      text not null check (reason in ('offensive', 'misleading', 'spam', 'other')),
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);

create index if not exists reports_created_at_idx on reports (created_at desc);
create index if not exists reports_open_idx on reports (created_at desc) where resolved_at is null;

alter table reports enable row level security;

revoke all on reports from anon, authenticated;
grant insert (event_id, venue_id, reason, note) on reports to authenticated;

drop policy if exists "Users send their own reports" on reports;
create policy "Users send their own reports" on reports
  for insert to authenticated
  with check (user_id = auth.uid());

-- Who sent it, when, and the names come from the database, never the request.
create or replace function reports_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare e record; v record;
begin
  if auth.uid() is null then
    raise exception 'Please sign in to report something' using errcode = '42501';
  end if;
  new.user_id     := auth.uid();
  new.email       := auth.jwt() ->> 'email';
  new.created_at  := now();
  new.resolved_at := null;
  new.resolved_by := null;
  new.note        := nullif(btrim(coalesce(new.note, '')), '');

  if new.event_id is not null then
    select id, name, venue_id into e from events where id = new.event_id;
    if not found then
      raise exception 'That event no longer exists' using errcode = 'P0002';
    end if;
    new.event_name := e.name;
    new.venue_id   := e.venue_id;
  elsif new.venue_id is null then
    raise exception 'Nothing to report' using errcode = '22023';
  end if;

  select name into v from venues where id = new.venue_id;
  new.venue_name := v.name;

  if (select count(*) from reports
      where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You have sent a lot of reports in the last hour. Please try again later.'
      using errcode = 'P0020';
  end if;
  return new;
end $$;

drop trigger if exists reports_before_insert on reports;
create trigger reports_before_insert before insert on reports
  for each row execute function reports_before_insert();

revoke execute on function reports_before_insert() from public, anon, authenticated;

-- Staff (reviewer or owner, with two-step) read and close them in /admin.
create or replace function staff_reports(lim int default 200)
returns table (id uuid, email text, event_id uuid, venue_id uuid, event_name text,
               venue_name text, reason text, note text, created_at timestamptz,
               resolved_at timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  perform public.require_staff('reviewer');
  return query
  select r.id, r.email, r.event_id, r.venue_id, r.event_name, r.venue_name,
         r.reason, r.note, r.created_at, r.resolved_at
  from reports r
  order by (r.resolved_at is null) desc, r.created_at desc
  limit least(greatest(coalesce(lim, 200), 1), 500);
end $$;

revoke execute on function staff_reports(int) from public, anon;
grant execute on function staff_reports(int) to authenticated;

create or replace function staff_resolve_report(rid uuid, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.require_staff('reviewer');
  update reports set resolved_at = now(), resolved_by = auth.uid()
   where id = rid and resolved_at is null
  returning * into r;
  if not found then
    raise exception 'Report not found or already closed' using errcode = 'P0002';
  end if;
  insert into staff_audit_log (actor, action, venue_id, venue_name, note)
  values (auth.uid(), 'resolve_report', r.venue_id, r.venue_name,
          coalesce(nullif(btrim(note), ''), r.reason || coalesce(': ' || r.event_name, '')));
end $$;

revoke execute on function staff_resolve_report(uuid, text) from public, anon;
grant execute on function staff_resolve_report(uuid, text) to authenticated;

-- ── Hidden venues ───────────────────────────────────────────────────────────

create table if not exists hidden_venues (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  venue_id   uuid not null references venues(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, venue_id)
);

alter table hidden_venues enable row level security;

revoke all on hidden_venues from anon, authenticated;
grant select, delete on hidden_venues to authenticated;
grant insert (venue_id) on hidden_venues to authenticated;

drop policy if exists "Own hidden venues: read" on hidden_venues;
create policy "Own hidden venues: read" on hidden_venues
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "Own hidden venues: add" on hidden_venues;
create policy "Own hidden venues: add" on hidden_venues
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Own hidden venues: remove" on hidden_venues;
create policy "Own hidden venues: remove" on hidden_venues
  for delete to authenticated using (user_id = auth.uid());
