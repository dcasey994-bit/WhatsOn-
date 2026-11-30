-- 019: Feedback from testers and users.
--
-- Sent from the app's "Send feedback" page through the `feedback` Netlify
-- function, which inserts *as the signed-in user* (so these rules apply) and
-- then emails hello@. Nobody can read feedback through the API except staff,
-- via staff_feedback().

create table if not exists feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email       text,
  kind        text not null default 'other' check (kind in ('problem', 'idea', 'other')),
  message     text not null check (char_length(btrim(message)) between 1 and 2000),
  app_version text check (char_length(app_version) <= 100),
  page        text check (char_length(page) <= 200),
  device      text check (char_length(device) <= 300),
  created_at  timestamptz not null default now()
);

create index if not exists feedback_created_at_idx on feedback (created_at desc);
create index if not exists feedback_user_idx on feedback (user_id, created_at desc);

alter table feedback enable row level security;

revoke all on feedback from anon, authenticated;
grant insert (kind, message, app_version, page, device) on feedback to authenticated;

drop policy if exists "Users send their own feedback" on feedback;
create policy "Users send their own feedback" on feedback
  for insert to authenticated
  with check (user_id = auth.uid());

-- Who sent it and when come from the session, never from the request; and a
-- runaway client cannot flood the inbox.
create or replace function feedback_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Please sign in to send feedback' using errcode = '42501';
  end if;
  new.user_id    := auth.uid();
  new.email      := auth.jwt() ->> 'email';
  new.created_at := now();
  new.message    := btrim(new.message);
  if (select count(*) from feedback
      where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You have sent a lot of feedback in the last hour. Please try again later.'
      using errcode = 'P0020';
  end if;
  return new;
end $$;

drop trigger if exists feedback_before_insert on feedback;
create trigger feedback_before_insert before insert on feedback
  for each row execute function feedback_before_insert();

-- Staff (reviewer or owner, with two-step) read it in /admin.
create or replace function staff_feedback(lim int default 100)
returns table (id uuid, email text, kind text, message text, app_version text,
               page text, device text, created_at timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  perform public.require_staff('reviewer');
  return query
  select f.id, f.email, f.kind, f.message, f.app_version, f.page, f.device, f.created_at
  from feedback f
  order by f.created_at desc
  limit least(greatest(coalesce(lim, 100), 1), 500);
end $$;

revoke execute on function staff_feedback(int) from public, anon;
grant execute on function staff_feedback(int) to authenticated;
revoke execute on function feedback_before_insert() from public, anon, authenticated;
