# WhatsOn? — Project Notes

## Working with the project owner
- **Whenever the owner has something to do, give full-depth, click-by-click
  instructions** — never "do X in Y" shorthand or "as before". Every time:
  the exact site/URL, every menu, tab and button name in order, exactly what
  to type or paste (in a code block), what they should see when it worked, and
  what to send back. Number the steps, group them by site, say roughly how
  long each part takes, and cover the likely snags (a screen that looks
  different, a greyed-out button). Repeat the full steps even if they were
  given earlier in the conversation.
- They use **Windows** (PowerShell, not bash) and Chrome.

## Repo layout
- `apps/web/` — the React app (this is where `npm run dev` / `npm install` are run from)
- `apps/web/netlify/functions/` — serverless functions (Stripe webhook)
- `supabase/migrations/` — numbered SQL migrations, run in order in the Supabase SQL editor
- `supabase/seed/` — demo data seed
- `netlify.toml` stays at the repo root with `base = "apps/web"`

## Deployment
- **Netlify auto-deploys from GitHub.** Pushing to the `claude/live-events-map-vRHxH` branch automatically triggers a Netlify build and deploy.
- **Netlify credits, not a deploy count.** The **Personal plan ($9/month,
  since Oct 29)** gives **1000 credits per billing period**; the period runs from the **29th** to the
  28th (e.g. Oct 29 – Nov 28) and resets to 1000. Every production deploy costs
  credits (roughly 15 each), and bandwidth, requests and function runs use some
  too — see Netlify → Usage & billing for the live balance. Push meaningful
  batches of changes, not single fixes; put `[skip netlify]` in a commit
  message to push without building.
- **App releases start from a commit.** Changing `release/android-version` or
  `release/ios-version` and pushing runs that platform's release workflow
  (Claude cannot press "Run workflow" — the GitHub App has no Actions
  permission). Android releases to Play Internal testing, signing in
  keylessly via Workload Identity Federation (`PLAY_WIF_PROVIDER` and
  `PLAY_SERVICE_ACCOUNT` repo variables; without them it leaves an `.aab` to
  upload by hand — docs/play-auto-upload.md); iOS
  uploads to TestFlight. The repo is public, so Actions minutes
  (macOS included) are free and unmetered; the limits are macOS runner
  availability (a queued job is cancelled after ~15 min — just re-run) and
  store review time. Use `[skip ci]` to push those files without
  building. See `release/README.md`.
- **iOS review status:** changing `release/ios-status-check` and pushing runs
  `ios-review-status.yml` (read-only, App Store Connect API key) — the version,
  its state and build, and the review submissions, in the run's log/Summary.
- **The iOS app is iPhone-only** (TARGETED_DEVICE_FAMILY 1, set in
  `ios-release.yml`, from 1.1.10). Never ship an iPad build: once public, iPad
  support can't be removed.
- **Store screenshots** come from `.github/workflows/store-screenshots.yml`,
  which runs `apps/web/scripts/store-screenshots.mjs` against the live site
  (iPhone 6.3" 1206×2622 — what App Store Connect asks for; Play 1080×2160) and commits the PNGs to
  `apps/web/store/screenshots/`. Re-run from Actions or by editing the script.
- **Batch app releases: about once a week**, not per change — each one goes
  through Google/Apple tester review and the owner has to promote it. Release
  straight away only for something badly broken (crash, sign-in, unusable
  screen). Database, Netlify function and email changes reach the apps without
  a rebuild; only on-screen changes need one.
- Live URL: https://whatsonapp.uk
- Netlify fallback URL: https://monumental-hamster-c09097.netlify.app
- Base directory: `apps/web` · Build command: `npm run build` · Publish directory: `dist`

## Stack
- React 19 + Vite 8, React Router v7
- Leaflet + react-leaflet (dark map, CartoDB tiles). CARTO needs a free key since
  Sept 2026 or tiles say "API KEY REQUIRED": `VITE_CARTO_KEY`, see `src/lib/mapTiles.js`
- Plain CSS, dark theme (`--bg: #0f0f14`, `--accent: #00ff88`), mobile-first (max-width 430px)
- **Light by default; asked on first open.** `ThemeChooser.jsx` asks light or
  dark once (not on /privacy, /terms, /reset-password, /delete-account); until
  they pick, or if they skip, it is light. Stored in `whatson_theme`
  (`light` | `dark` | `system`, Settings → Appearance), applied by an inline
  script in index.html before the page draws, and by `themeStore.js` — which
  also sets the apps' status bar icons (@capacitor/status-bar) to match.
- **Desktop layout from 1024px wide**, same pages and URLs. The bottom tabs become
  a rail down the left, `#root` fills the window, and each page widens itself in
  an `@media (min-width: 1024px)` block in its own stylesheet. `.page-column`
  and `.card-grid` (index.css) are the shared pieces; `useIsDesktop()` is for the
  rare JS difference (the list beside the Discover map). Below 1024px — and so
  in the apps — nothing changes: check phone screenshots are identical after
  touching layout.
- Supabase for auth + database
- **Logo:** "Whats" and "?" in the brand green, "On" in black — always use
  `<Wordmark />` (`src/components/Wordmark.jsx`), never type it out. On dark
  backgrounds (dark theme, the Play feature graphic) "On" is white, since black
  would disappear.

## Supabase
- Project URL: `https://lqafmjidqbshssqrxmkr.supabase.co` — read from `VITE_SUPABASE_URL`;
  nothing in `src/` hardcodes it. Moving auth to `auth.whatsonapp.uk` so the Google
  sign-in screen stops naming supabase.co: `docs/google-sign-in-domain.md`
- Auth providers enabled: Google OAuth, Apple, Email + password (`signInWithPassword` / `signUp`, not magic link)
- **Sign in with Apple runs two different flows.** On the web it is an OAuth
  redirect authenticated against a **Services ID** + signed client secret; on
  iOS it is the native sheet, which identifies the app by its **bundle id**
  (`uk.whatsonapp.app`) and needs that in the provider's *Authorized Client IDs*.
  Both must be configured or one platform works and the other does not. Not
  offered on Android — see `hasAppleSignIn()` in `src/lib/platform.js`.
- **Google on the website** uses Google's own button (`src/lib/googleIdentity.js`)
  and `signInWithIdToken`, so Google's screen names whatsonapp.uk, not
  supabase.co. Needs `VITE_GOOGLE_CLIENT_ID`; without it, and in the native apps,
  it is the redirect flow. Setup: `docs/google-sign-in-domain.md` step 0.
- **Google in the apps** uses the native sheet (`src/lib/nativeGoogle.js`,
  @capgo/capacitor-social-login) + `signInWithIdToken`, falling back to the
  Custom Tab redirect. Android needs Android OAuth clients (package + SHA-1) in
  Google Cloud; iOS client id `861737469179-aaj1p2l1fmk7qk98s0g1s2d855dch93o` is built in via the workflows (a `VITE_GOOGLE_IOS_CLIENT_ID` repo variable overrides). Step 0b.
- Tables: `saved_events`, `going_events`, `venues`, `events` (RLS enabled); schema in `supabase/migrations/001_schema.sql`
- **Repeating events** are ordinary event rows sharing a `series_id` (migration 015),
  one per date, so nothing that lists events needs to know about them. Dates come
  from `src/data/recurrence.js`; "this and later dates" edits and deletes filter
  on `series_id` + `date >=`.
- **Venue numbers:** views are a counter (`event_view_counts`, bumped by the
  `record_event_view` RPC from the event page — once per browser per day, never
  for the venue's own team or the preview route). Views, saves and going per event
  come from `get_venue_event_stats`, which only answers members of that venue.
- `saved_events.event_id` / `going_events.event_id` are **uuid with a foreign key to
  events** (migration 016). Until then they were integer in the live database,
  so no save or "going" since events moved into the database was ever stored.
- **Deleting a venue** goes through the `delete_venue()` RPC (admins only; events,
  team, saves and goings cascade). It refuses while a Stripe subscription is
  live — deleting the row would not stop the billing. UI: bottom of the venue's
  Edit screen.
- **Safe areas**: use `--safe-top` etc. (index.css), never `env()` directly — on
  Android they come from Capacitor's `--safe-area-inset-*`, which older WebViews
  need. Pages without `<Header>` must pad their own top by `--safe-top`.
- Venue public profile fields: `cover_image_url`, `about` (≤500), `instagram` (bare
  handle), and the week's times (migration 022): `hours` and `kitchen_hours`, jsonb
  `{ mon: {open:'12:00', close:'23:00'} | null, … }` (null = closed; the column
  null = not set; close ≤ open runs past midnight). Logic in
  `src/data/openingHours.js` (London time), edited with `HoursEditor`, shown by
  `OpeningHours` and as "Open until…" on the map card. The old free-text
  `opening_hours` is only a fallback until a venue sets the week.
- **Map cards** (tap a pin): `MapEventSheet`, `MapVenueEventsSheet`,
  `MapVenueSheet`, sharing `MapCardHero` + `map-card.css` — the photo (event's,
  else the venue's cover; with neither, no picture, just a slim row with the
  type label and ✕ — owner's choice),
  area from the postcode (`src/lib/area.js`), date · time · price, tags. Event
  queries join the venue's cover and times for this.
- **Auth emails** go through **Resend** (custom SMTP in Supabase → `smtp.resend.com`,
  sender `WhatsOn? <no-reply@whatsonapp.uk>`), with branded templates for Confirm
  signup, Reset password and Change email (`docs/email-setup.md`). Supabase's own
  sender is limited to a few emails an hour — never switch back to it.
- **Human mail is Google Workspace** (since 5 Dec 2026): MX → Google, SPF
  `v=spf1 include:_spf.google.com ~all` (only one SPF record on the root),
  DKIM selector `google`. hello@ is a Google **Group** (free; "Who can post" =
  External, or app emails bounce) delivering to both team members. Resend's
  own records live on `send.whatsonapp.uk` and are separate. DMARC is still
  `p=none`; tighten to quarantine once Google and Resend mail have passed for
  a couple of weeks. Cloudflare Email Routing is off — it clashes with
  Workspace MX.
- **whatsonapp.uk is registered and its DNS hosted at Cloudflare** (not Netlify).
  DNS changes go in Cloudflare → whatsonapp.uk → DNS → Records; records for
  Netlify must be grey-cloud "DNS only". Resend's records were added by its
  Cloudflare auto-configure.
- Env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) in `.env` locally and Netlify env settings.

## "Get the app" on the mobile website
- Safari on iPhone: Apple's Smart App Banner (`apple-itunes-app` meta in
  index.html). Other phone browsers: `AppBanner.jsx`, a strip above the page
  with a Get button (store links in `src/lib/appStores.js`). Not in the apps
  or on computers; ✕ hides it for 30 days. Chrome must not offer to install
  the website itself: the manifest prefers the Play app
  (`prefer_related_applications`, vite.config.js) and index.html cancels
  `beforeinstallprompt`. Android
  phones get the Google Play link (`PLAY_PUBLIC`, on since Play production,
  23 Dec 2026). Full-height pages subtract `--app-banner-h`.

## Usage statistics (PostHog)
- `src/lib/analytics.js`, `track(name, props)`: ten anonymous actions sent to
  PostHog **EU** (project 417049) in its cookieless format, by hand, not with
  posthog-js. Needs "cookieless tracking" on in the PostHog project or every
  event is dropped. Plan and list: `docs/posthog-plan.md`.
- **Never send** email, name, user id, location, page addresses or anything
  typed. A new action or property means checking the Privacy page and both
  stores' privacy forms. No week-to-week retention: the format has no lasting id.
- **Opt-in** (owner's choice: look like other websites): `PrivacyPrompt`,
  Accept / Decline with equal weight; nothing is sent without Accept. On/off
  switch (`UsageStatsSwitch`): Account settings and /privacy. Only whatsonapp.uk
  and the apps send; demo accounts and a venue's own team are not counted.

## Feedback
- "Send feedback" (profile menu and Account settings) opens `/feedback`
  (`FeedbackPage.jsx`). The `feedback` Netlify function inserts into the
  `feedback` table *as the user* (migration 019: insert-only, sender and email
  set by a trigger, 10 an hour) and emails hello@ via Resend, Reply-To the
  sender. Staff read it in /admin → Feedback (`staff_feedback()` RPC).

## Tags, features and Advanced search
- Migration 023. A fixed list we choose (`src/data/tags.js`, matched by
  `known_venue_features()` / `known_event_tags()` in the database — add a new
  one in both). `venues.features` (beer garden, step-free…); `events.tags`
  (covers band, drag…, max 5, offered by category); `events.features` is null
  = same as the venue (follows later changes), or a list set for that event.
  Venues tick them on Edit venue and the event form (`TagPicker`).
- Shown as chips on event and venue pages (`TagChips` — tapping one opens
  Browse filtered to it) and on the map cards. The search box matches them
  and their everyday words (`words` in tags.js), every word typed must match.
- **Advanced search** (`AdvancedSearch.jsx`, `data/advancedSearch.js`): a 🔍
  button with no text (owner's choice), green when filters are on — beside the search box on Browse, first in the filter row on
  Discover. Filters are held in memory (kept while the app is open, reset next
  open), shared by both pages, applied on the phone to the loaded events.
  Within a section choices are OR, sections AND, venue features AND. Its date is
  one picked day, today or later; then the day strip steps aside, and tapping a
  day there hands it back.
  No quick-filter chips (owner's choice). Demo venues/events are tagged for App Review.

## Food & Drink Specials
- Migration 024, `venue_specials` table: happy hours, 2-for-1, set menus,
  brunch, roasts… kept on the **venue, not the events map** (owner's choice). Each runs
  every week (days + times) or on one date (drops out once past); London time,
  end ≤ start runs past midnight. Kinds in `src/data/specials.js` and the table's
  check. **Any venue member (Events Managers too) manages them** — dashboard →
  Food & Drink Specials (`SpecialsManager`); opening/kitchen times stay
  Admin-only. No limit per venue.
- Shown on the venue page (`SpecialsList`, "On now · until 19:00"), the venue
  map card (on now), the event page and event map card ("… during this event").
  Advanced search: kinds, "special on now" (venues), "special during the event"
  (events); the search box matches them. All loaded once (`loadAllSpecials`, App.jsx).

## Report and hide (the stores' user-generated-content rules)
- Migration 021. Every event and venue page ends with **Report** and **Hide
  this venue** (`ReportHide.jsx`; not on the venue's own preview, nor for its
  team). Both need an account. Apple 1.2 and Google Play's UGC policy require
  them, and App Review asks to see them in the screen recording.
- **Report** → `report` Netlify function → `reports` table, inserted *as the
  user* (who/what/names set by a trigger, 10 an hour), then emailed to hello@.
  Staff see and close them in /admin → Reports (`staff_reports()`,
  `staff_resolve_report()`, logged in Activity). **The Terms promise action
  within 24 hours.**
- **Hide** → `hidden_venues` (own rows only). `hiddenVenuesStore.js` loads it on
  sign-in; `EventsContext` drops hidden venues' events everywhere, and
  `useWithoutHidden` drops the venues from the venue lists. Undo: Account
  settings → Hidden venues.

## Drafts and photos
- **Unfinished forms are kept on the device** (`src/lib/drafts.js`, localStorage,
  keyed by user; 30 days): venue registration, and a new event per venue. They
  are cleared when the venue is registered / the event posted, or by "Start
  again". Edits to existing events are not drafted.
- **Every photo upload goes through `<PhotoField>`**: a crop screen
  (react-easy-crop, whole photo shown) with a choice of **Landscape 16:9** or
  **Portrait 4:5** (posters), pre-picked from the photo's shape, then
  `uploadEventImage`. The shape is stored (`events.image_shape`,
  `venues.cover_shape`, migration 026) and pages lay out by it: a portrait
  image is shown whole above the title on event/venue pages, and beside the
  title on map cards (`MapCardPoster`). Tapping any image opens it full screen
  (`ImageViewer`, tap to zoom). GIFs and photos the browser
  cannot open (HEIC on desktop) skip the crop.

## Staff review (venues go live only once checked)
- Migration 018. `venues.review_status` `pending` → `approved` | `rejected`; a venue
  is on the map only when approved (`venue_is_live()`, used by the events read
  policy; the venues read policy hides unapproved venues from everyone but their
  team and staff). Review fields are server-only, like billing.
- **Staff** = `staff` table (`owner` | `reviewer`). No direct table access; every
  staff action is a `staff_*` RPC that calls `require_staff()`: on the list AND
  signed in with two-step (JWT `aal2`, a TOTP authenticator). Owners add/remove
  staff from /admin; every action lands in `staff_audit_log`.
- **/admin is website only** (Apple's hidden-features rule) — `AdminPage.jsx`,
  `staffStore.js`. Decisions go through the `staff-review` Netlify function, which
  calls the RPC *with the staff member's own token* (so the database checks
  apply) and emails the venue. `venue-submitted` emails staff
  (`STAFF_NOTIFY_EMAIL`, default hello@whatsonapp.uk) when a venue is created or
  resubmitted. Shared email shell: `netlify/lib/email.js`.

## Stripe (subscriptions) — switched off during launch
- **Payments are off.** New venues are `subscription_status = 'free'`; nothing about
  billing shows unless `VITE_PAYMENTS_ENABLED=true`. The Stripe flow below is kept,
  dormant. Existing subscriptions (The Crown) keep running in Stripe.
- Venue mode is free for 12 months, then £20/month. **The free year runs in
  Stripe** (migration 017): a new venue is `pending` (saved, off the map) until
  its admin adds a card on Stripe Checkout, which starts a subscription with a
  365-day trial — `TRIAL_DAYS` in `netlify/functions/venue-checkout.js`. Stripe
  sends the reminder and starts charging; the webhook mirrors its status
  (`trialing` → `active` → `archived`) and `trial_ends_at`. The length must
  agree with the Terms page. Demo accounts' venues skip the card (live on a
  12-month date in `protect_venue_billing()`), so app reviewers see the venue
  side. A free year is given once per venue; reactivating has no trial.
- **Apps never show a price or open Stripe.** A venue created in the app is
  emailed its activation link (`venue-setup-email` function, via Resend —
  needs `RESEND_API_KEY` in Netlify, in every deploy context). The email's
  button is a **one-tap signed link** (`activate` function) straight to Stripe
  Checkout — no sign-in — valid 7 days, signed with `ACTIVATION_LINK_SECRET` or
  else the Stripe webhook secret (`netlify/lib/venueCheckout.js`). Expired links
  fall back to `/manage/venues/<id>?activate=1`, which continues to Stripe after
  sign-in. UI: `VenueBillingCard.jsx`.
- **Billing columns are server-only.** `subscription_status`, `trial_ends_at`,
  `stripe_*`, `is_demo` and `user_id` ignore writes from the app (the
  `anon`/`authenticated` roles) — a trigger resets them. Only the webhook
  (service role) and the SQL editor can change them. The trigger also makes a
  venue's creator its first admin.
- `profiles` (emails) is readable only for your own row. Looking someone up by
  email goes through the `add_venue_member()` RPC.
- `subscription_status` on venues: `pending` | `trialing` | `active` | `archived`
- Checkout: `venue-checkout` function creates a Stripe Checkout Session for the
  one active £20/month price (or `STRIPE_PRICE_ID`). The old Payment Link
  (`VITE_STRIPE_PAYMENT_LINK`) is no longer used.
- **Web only.** Activation and Manage subscription are hidden and `startVenueActivation()` no-ops when `isNative()`, because both stores require in-app purchases of digital services to use their own billing (Apple 3.1.1 rejects outright). Venues subscribe at whatsonapp.uk; the app shows status.
- Webhook: `apps/web/netlify/functions/stripe-webhook.js` handles `checkout.session.completed`, `customer.subscription.updated` (must be enabled on the Stripe endpoint), `customer.subscription.deleted`
- Webhook env vars: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`
- Setup steps: (1) Create £20/mo product + Payment Link in Stripe dashboard, (2) Add webhook endpoint `https://[site]/.netlify/functions/stripe-webhook` in Stripe, (3) Set all env vars in Netlify.

## Scope
- South London focus: Clapham, Balham, Tooting
- Two-sided marketplace: customers discover events on a map; venues self-list events
- Events and venues live in Supabase; there is no mock/fallback data. `apps/web/src/data/events.js` holds only the category definitions.
- Event categories: Live Music, Entertainment (comedy, drag, cabaret, karaoke), Quiz Night, Live Sports, Food & Drink (`food`, since migration 025: hosted occasions — tastings, supper clubs, meet the brewer; regular deals are venue specials instead). Retired keys are remapped by `getCategory()`. Apps built before 025 show `food` as Live Music.
