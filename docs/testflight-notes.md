# TestFlight and Play review text

Ready to paste. Character limits are Apple's / Google's; each is within them.

## TestFlight → Test Information

**Beta App Description** (what testers see before installing, 4000 max)

```
WhatsOn? shows what's happening tonight in Clapham, Balham and Tooting — live music, comedy, quizzes and sport — on one map. Venues post their own events.

You're testing an early version. Everything works, but there are not many venues on it yet.
```

**What to Test** (shown with each build, 4000 max)

```
Thanks for testing! Please try:

1. Open the map — does it centre on you? Tap a pin and open an event.
2. Browse the list and filter by type (Live Music, Entertainment, Quiz Night, Live Sports).
3. Sign in (email, Google or Apple), save an event and mark one as Going. Check they appear under Saved.
4. Share an event with a friend.
5. If you run a venue or fancy pretending to: Settings → Default mode → My Venue, then add a venue and post an event with a photo. Try a weekly repeating event.

Anything confusing, broken or slow: take a screenshot and use "Share Beta Feedback", or Settings → Send feedback in the app. Your version number is at the bottom of Settings.
```

**Feedback email:** your Gmail until hello@whatsonapp.uk exists.

**Marketing URL:** `https://whatsonapp.uk` · **Privacy Policy URL:** `https://whatsonapp.uk/privacy`

## Beta App Review information (Apple) and App access (Google)

**Sign-in required:** Yes

**Username / password:** the reviewer test account (see below).

**Notes for the reviewer**

```
WhatsOn? lists live events at pubs and venues in South London on a map.

Browsing needs no account. The review account is set up as a demo account, so the map is populated with sample venues and events. To see the venue side: Settings → Default mode → My Venue → add a venue (any South London address) → post an event.

Venue subscriptions are not sold in the app. Venues get 12 months free and subscribe on our website; the app only shows their status.

Location is used only on the device to centre the map. Account deletion: Settings → Delete account.
```

## The reviewer test account

A real account that is not yours, flagged as a demo account so reviewers see
a busy map instead of an empty one.

1. Sign up on https://whatsonapp.uk with an address you control but don't use
   to sign in — a Gmail "plus" address works: `yourname+review@gmail.com`
   delivers to your normal inbox.
2. Confirm the email, sign in once.
3. Ask Claude to make it a demo account (it runs
   `update profiles set is_demo = true where email = '…'`).
4. Put the address and password in TestFlight → Test Information → Beta App
   Review Information, and in Play Console → App content → App access.
