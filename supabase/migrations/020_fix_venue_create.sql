-- 020: Registering a venue failed with "new row violates row-level security
-- policy for table venues" (since 018).
--
-- The app inserts and reads the row back in one statement (insert … returning).
-- Postgres checks the new row against the venues READ policy as part of that.
-- After 018 an unapproved venue is readable only by its team or staff, and the
-- creator joins the team in an AFTER INSERT trigger — too late for that check.
-- So every new (pending) venue was refused.
--
-- Fix: the creator can always read their own venue. user_id is the creator,
-- set on insert (the insert policy requires it to be auth.uid()) and ignored
-- on update by protect_venue_billing(), so this widens nothing for anyone else.

drop policy if exists "venues: read visible" on venues;
create policy "venues: read visible" on venues
  for select using (
    is_demo = viewer_is_demo()
    and (
      review_status = 'approved'
      or user_id = auth.uid()
      or is_venue_member(id)
      or is_staff()
    )
  );
