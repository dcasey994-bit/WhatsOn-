# Inviting testers

Google needs **12+ Android testers opted in for 14 days in a row** on Closed
testing before the app can go public. Invite ~15: some never get round to it.
iPhone testers come through TestFlight and don't count towards Google's 12, but
their feedback counts just as much.

## What you need before sending

| | Where to get it |
|---|---|
| **Android opt-in link** | Play Console → WhatsOn? → Test and release → Testing → Closed testing → *Closed testing - 1st run* → **Testers** tab → "Join on the web" → **Copy link** |
| **iPhone public link** | App Store Connect → WhatsOn? → TestFlight → your **External** group → **Public Link** → copy (only after Apple's beta review) |
| **Their Google email (Android)** | Each Android tester's Gmail / Google account goes on the *WhatsOn testers* email list **before** they open the link, or the link says they're not allowed |

## Message to send (WhatsApp / text / email)

Replace the two `[links]`. Send Android people the first half, iPhone people
the second, or the whole thing to a group.

```
Hey! I've built an app called WhatsOn? — it shows what's on tonight round Clapham, Balham and Tooting (gigs, comedy, quizzes, live sport) on a map. Before it goes public I need people to test it for a couple of weeks. Would you be up for it? Takes 2 minutes to set up.

📱 ANDROID
1. Tap this link on your phone (signed in to your Google account): [ANDROID LINK]
2. Tap "Become a tester"
3. Tap "Download it on Google Play" and install
Please keep it installed for at least 2 weeks — Google needs that before it can go public!

🍎 IPHONE
1. Install "TestFlight" from the App Store (it's Apple's own testing app)
2. Open this link on your iPhone: [IPHONE LINK]
3. Tap "Accept", then "Install"

Then just use it like normal — have a look what's on, save a few events, tell me anything that's confusing, broken or slow. There's a "Send feedback" button in Settings, or just message me. Thanks!! 🙏
```

## Short reminder (send around day 7)

```
Quick one — thanks for testing WhatsOn? 🙏 Could you open it once or twice this week? Google checks testers are actually using it before it lets me launch. Any feedback, good or bad, very welcome!
```

## Things testers commonly hit

- **Android: "You're not a tester" / app not found** → their Google account
  isn't on the email list, or they're signed into a different Google account on
  the phone. Add the right email in Play Console → Testers tab → the list →
  Save, then they open the link again.
- **Android: opted in but nothing to install** → the closed test isn't approved
  yet, or Play hasn't caught up (up to a few hours). Clearing the Play Store's
  cache helps: Settings → Apps → Google Play Store → Storage → Clear cache.
- **Opting in doesn't count without installing.** Google counts testers who
  opted in *and* installed from Play.
- **iPhone: "This beta isn't accepting any new testers"** → the public link's
  tester limit is reached, or the build expired (90 days). Raise the limit in
  the External group, or ask Claude for a new build.
- **Email sign-up: no confirmation email** → check Spam; it comes from
  `no-reply@whatsonapp.uk`.
