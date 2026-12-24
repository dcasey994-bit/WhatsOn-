# PostHog: plan for the next app release (iOS 1.1.13, Android 1.1.12)

Status: built 24 Dec 2026 and on the website; in the apps from iOS 1.1.13 and
Android 1.1.12, once the store forms are updated.

## Approach: anonymous counts, with an Accept / Decline pop-up (since 25 Dec 2026)
- PostHog Cloud **EU**, cookieless format, sent by our own small sender rather
  than `posthog-js` (128 KB, and it adds page addresses to every event): nothing
  stored on the device; PostHog tells visits apart with a hash made on its
  servers. Never call `identify()`.
- Why: the UK statistics exception (PECR, since Feb 2026) covers aggregate use
  of the service, not following individuals; the provider may only use the
  data for us; people must be told and be able to object simply and for free.
- Cost of this: no week-to-week retention. Signed-in return visits would need
  another source; following everyone else needs a consent pop-up (`on_reject`).
- Turn off PostHog's "AI training on anonymized data"; sign the DPA.

## What is sent
app_opened, event_viewed, venue_viewed, search_used (had results or not),
filter_used, event_saved, event_going, signed_up, get_app_tapped,
venue_registered. Properties: platform, app version, category, venue/event id
(public), filter keys.

Never sent: email, name, user id, location, typed search words, form contents.
Autocapture, automatic page views, session replay, surveys and heatmaps off.
**Strip URLs** ($current_url, $referrer, …): the reset-password link carries a token.
Not counted: demo venues/accounts, /admin, a venue's own team, previews.

## Build
1. `src/lib/analytics.js`: `track()`; does nothing when switched off or
   anywhere but whatsonapp.uk and the apps.
2. Calls at the ten places above.
3. "Share anonymous usage statistics" switch: Account settings and the public
   Privacy page. `PrivacyPrompt` asks first; only Accept sends.
4. Privacy page: PostHog, what, why, EU, how to switch off, new date.
5. Update the "no analytics" lines: play-listing.md, app-review-reply.md,
   App Review Notes.
6. Tests: switch off = zero requests; no URL/token/email in any payload; app
   works when PostHog is blocked or offline.

## Verify while building
- Cookieless mode works inside the apps (Capacitor WebView), and any project
  setting it needs.
- DPA wording against the ICO's third-party condition.

## Order
1. Website first; check figures for 2–3 days.
2. Store forms: Apple App Privacy → Usage Data → Product Interaction,
   Analytics, not linked, no tracking. Play Data safety → App activity → App
   interactions, collected, optional, Analytics.
3. Release both apps.
