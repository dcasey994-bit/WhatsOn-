-- WhatsOn? — The free year runs in Stripe, not in our database.
--
-- Before: a new venue went live at once on a 12-month trial counted here, and
-- the Subscribe button charged £20 straight away, during that free year.
--
-- Now: a new venue is 'pending' — saved, editable, off the map — until its
-- admin adds a card on Stripe's own checkout page. That checkout starts a
-- subscription with a 365-day free trial; Stripe sends the reminder before it
-- ends and starts charging on the day. The webhook mirrors Stripe's status
-- into subscription_status ('trialing' → 'active' → 'archived') and
-- trial_ends_at.
--
-- Demo accounts skip the card: their venues are samples, and app reviewers
-- signed in with one need to see the venue side working.
--
-- Safe to re-run.

-- A pending venue has no trial yet, so no end date.
alter table venues alter column trial_ends_at drop not null;

alter table venues drop constraint if exists venues_subscription_status_check;
alter table venues add constraint venues_subscription_status_check
  check (subscription_status in ('pending', 'trialing', 'active', 'archived'));

create or replace function protect_venue_billing()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.stripe_customer_id     := null;
    new.stripe_subscription_id := null;
    if public.viewer_is_demo() then
      -- Sample venues: live straight away, no card.
      new.subscription_status := 'trialing';
      new.trial_ends_at       := now() + interval '12 months';
    else
      -- Off the map until Stripe confirms a card (venue-checkout function).
      new.subscription_status := 'pending';
      new.trial_ends_at       := null;
    end if;
  else
    new.subscription_status    := old.subscription_status;
    new.trial_ends_at          := old.trial_ends_at;
    new.stripe_customer_id     := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.is_demo                := old.is_demo;
    new.user_id                := old.user_id;
  end if;
  return new;
end $$;

revoke execute on function protect_venue_billing() from public, anon, authenticated;
