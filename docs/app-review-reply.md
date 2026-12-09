# Reply to App Review: Guideline 2.1, Information Needed (9 Dec 2026)

Apple asked for a screen recording and seven answers before reviewing 1.1.10.
Paste the text below as the reply in App Store Connect, attach the recording,
and paste the same text into App Review Information → Notes.

The sign-in details themselves go in App Review Information → Sign-In
Information, never in this file (the repo is public).

```
Hello, and thank you for reviewing WhatsOn?. Answers to each point:

1. SCREEN RECORDING
Attached, recorded on an iPhone running the latest iOS. It starts with launching the app and shows, in order: browsing the map and events without an account; creating a new account with email, confirming it and signing in; saving an event and marking it as Going, then finding it under Saved; reporting an event; hiding (blocking) its venue, seeing its events disappear, and undoing that in Account settings; the venue side (switching to "My venue" and starting to add a venue); and deleting the account from Account settings. The app has no paid content or features.

2. PURPOSE AND AUDIENCE
WhatsOn? shows what's on tonight at pubs, bars and music venues in Clapham, Balham and Tooting in South London: live music, comedy, quiz nights and live sport, all on one map. It is for adults (18+) who live in or visit the area. The problem it solves: these events are scattered across chalkboards and dozens of separate venue social media accounts, so people miss what's on near them. Venues get a free, simple way to list their own events.

3. HOW TO USE IT
- No account is needed to browse. Open the app: the map shows the day's events. Use the day strip and the category filters, or the Browse tab for a list. Tap any event for details and its venue.
- To save events, mark Going, or use the venue side, sign in with the demo account in Sign-In Information. It is a demo account, so it sees our sample venues and events.
- Venue side: tap the initials (top right) → Mode → "My venue". From there you can add a venue and post events. New venues are checked by our team before they appear publicly; the demo account's venues skip that check so you can see the full flow.
- Report and block: at the bottom of every event page and venue page there are "Report this event" (or "Report this venue") and "Hide this venue". A report goes straight to our team, who act on it within 24 hours. "Hide this venue" blocks that venue: its events no longer appear on the user's map or lists, and it can be undone in Account settings → Hidden venues. Both need the user to be signed in.
- Account deletion: initials → Account settings → "Delete my account" at the bottom. It deletes the account and everything saved to it straight away.

4. EXTERNAL SERVICES
- Supabase: database, sign-in and photo storage
- Sign in with Apple and Google Sign-In: optional sign-in methods
- CARTO and OpenStreetMap: map tiles
- Netlify: hosts our website and the small server functions that send feedback and venue emails
- Resend: sends account emails (confirmations and password resets)
There are no payments, adverts, analytics, tracking or AI services in the app.

5. REGIONAL DIFFERENCES
The app works the same everywhere. Its content is local to South London, so it is offered in the United Kingdom.

6. REGULATED INDUSTRY / THIRD-PARTY MATERIAL
Not applicable. WhatsOn? is not in a regulated industry. Event details and photos are posted by the venues themselves; each venue is checked by our team before it appears, users can report any event, and we remove anything that breaks our Terms (https://whatsonapp.uk/terms). Contact: hello@whatsonapp.uk.

7. IN-APP PURCHASES
None. The app is free and has nothing to buy.

Kind regards,
The WhatsOn? team
```
