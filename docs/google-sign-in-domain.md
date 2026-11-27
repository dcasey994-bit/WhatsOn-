# Getting whatsonapp.uk onto the Google sign-in screen

Signing in with Google shows:

> Sign in — to continue to **lqafmjidqbshssqrxmkr.supabase.co**

That string is the host Google will send the user *back* to: the redirect URI
registered against the OAuth client. Supabase runs the handshake on our behalf,
so its host is the one Google names. No setting in this repo changes it — you
either change where Google redirects, or stop redirecting.

Do step 1 regardless. On the **website**, step 0 fixes it for free. Step 2
fixes every platform at once but needs a paid Supabase plan.

---

## 0. Website: Google's own button (free, in the code)

The sign-in page can use Google's "Sign in with Google" button instead of the
redirect. It opens a Google popup over our own page and hands back an ID token,
which goes to Supabase with `signInWithIdToken()`. Nothing is redirected through
supabase.co, so Google names **whatsonapp.uk** instead. Code:
`src/lib/googleIdentity.js`.

It is off until the client ID is set, and falls back to the redirect button if
Google's script cannot load, so deploying the code changes nothing on its own.

1. Google Cloud Console → **APIs & Services → Credentials →** the **Web**
   OAuth client (the one whose ID and secret are in Supabase → Authentication →
   Sign In / Providers → Google)
2. Under **Authorized JavaScript origins**, add:
   - `https://whatsonapp.uk`
   - `https://monumental-hamster-c09097.netlify.app` (the fallback URL)
   - `http://localhost:5173` (local dev, optional)
3. Copy the **Client ID** (ends `.apps.googleusercontent.com`; it is public, not
   a secret)
4. **Netlify** → Site configuration → Environment variables → add
   `VITE_GOOGLE_CLIENT_ID` with that value → **Trigger deploy**
5. In Supabase's Google provider, leave **Skip nonce checks** off. If the client
   from step 1 is *not* the one in Supabase's Client ID field, add it to
   **Authorized Client IDs** there.
6. Sign in with Google in a private window and check the popup.

**Not covered:** the Android and iOS apps still use the redirect, because
Google's script does not run inside the app's WebView. Fixing those means
native Google sign-in (a Capacitor plugin plus an Android OAuth client tied to
the Play signing key), or step 2.

---

## 0b. Apps: Google's native sheet (free, in the code)

`src/lib/nativeGoogle.js` signs in with the phone's own Google sheet
(@capgo/capacitor-social-login) and hands the ID token to Supabase, the same
way the website button does — so the apps stop naming supabase.co too. Until a
platform is set up it falls back to the Custom Tab redirect.

All in Google Cloud project **whatson-498719**, APIs & Services → Credentials:

1. **Android** — two OAuth clients of type *Android*, package
   `uk.whatsonapp.app`, one with the **App signing key** SHA-1 and one with the
   **Upload key** SHA-1 (both in Play Console → App integrity → App signing).
   Their ids are not used anywhere: Google matches the app by fingerprint, and
   the token's audience is the *web* client id, which the builds already carry.
   **Release Android only after these exist** — without them the sheet fails
   with `[28444] Developer console is not set up correctly` rather than falling
   back.
2. **iOS** — one OAuth client of type *iOS*, bundle `uk.whatsonapp.app`. Put
   its id in the workflows' `VITE_GOOGLE_IOS_CLIENT_ID` default (currently
   `861737469179-aaj1p2l1fmk7qk98s0g1s2d855dch93o`); the iOS build
   then turns native sign-in on and registers the reversed id as a URL scheme.
3. **Supabase** → Authentication → Providers → Google → **Client IDs**: add the
   iOS client id after the web one (comma-separated). Leave **Skip nonce
   checks** off — both platforms pass the nonce.

If the OAuth consent screen is still in *Testing*, only accounts listed as
test users can sign in.

## 1. Brand the consent screen (free, ~5 minutes)

Worth doing whichever route follows, and it may improve the screen on its own.

1. Google Cloud Console → the project holding the OAuth client
2. **APIs & Services → OAuth consent screen → Branding**
3. Set:
   - **App name**: `WhatsOn?`
   - **User support email**: dcasey994@gmail.com
   - **App logo**: `apps/web/store/play-icon-512.png`
   - **Application home page**: `https://whatsonapp.uk`
   - **Privacy policy**: `https://whatsonapp.uk/privacy`
   - **Terms of service**: `https://whatsonapp.uk/terms`
4. Under **Authorized domains**, add `whatsonapp.uk`. Leave
   `lqafmjidqbshssqrxmkr.supabase.co` alone — see below.
5. Save, then sign in with Google in a private window and look at the screen.

**Tried, and it does not fix the screen.** Branding was set in full and the
sign-in screen still reads `lqafmjidqbshssqrxmkr.supabase.co`. Authorized
domains are meant to be ones you can prove you own in Search Console;
`supabase.co` is not one of ours, so Google has no basis to show our app name
in place of it. Do the branding anyway — it is right for the consent screen in
its own right — but step 2 is the only thing that changes the host.

**Status: deferred until closer to public launch.** The people who see this
today are named testers on the internal track. It matters when strangers
arrive from the Play listing, and the whole move is better done in one sitting
than in pieces around a release.

### Do not remove the supabase.co authorized domain yet

Every redirect URI's domain must be registered as an authorized domain, and
`https://lqafmjidqbshssqrxmkr.supabase.co/auth/v1/callback` is still the
redirect URI. Removing the domain while that URI is live leaves the OAuth
client inconsistent and sign-in fails. Order, after step 2 is working:

1. Remove the old **redirect URI** (2c step 8)
2. Sign in again to confirm
3. *Then* remove the `lqafmjidqbshssqrxmkr.supabase.co` **authorized domain**

---

## 2. Move Supabase auth to auth.whatsonapp.uk

Fixes web and the Android Custom Tab together, because both go through this
host. Requires the Supabase **Custom Domain** add-on, which requires a paid
plan — check current pricing in the dashboard.

### 2a. Supabase

1. Dashboard → **Project Settings → General → Custom Domains**
2. Enable the add-on, enter `auth.whatsonapp.uk`
3. It gives you a **CNAME** and a **TXT** verification record

### 2b. DNS (wherever whatsonapp.uk is registered)

4. Add the CNAME and TXT exactly as given
5. Back in Supabase, **Verify**, then **Activate**. Propagation is usually
   minutes; the dashboard will keep failing verification until it lands.

### 2c. Google Cloud

6. **APIs & Services → Credentials →** the Web OAuth client
7. Under **Authorized redirect URIs**, add:
   `https://auth.whatsonapp.uk/auth/v1/callback`
8. Leave the old `https://lqafmjidqbshssqrxmkr.supabase.co/auth/v1/callback` in
   place until everything is confirmed working, then remove it.

### 2d. Supabase auth config

9. **Authentication → URL Configuration** — confirm Site URL is
   `https://whatsonapp.uk` and the redirect allow-list still covers it.

### 2e. This repo — one env var, three places

`VITE_SUPABASE_URL` changes from
`https://lqafmjidqbshssqrxmkr.supabase.co` to `https://auth.whatsonapp.uk`:

10. **Netlify** → Site configuration → Environment variables → redeploy
11. **GitHub** → repo Settings → Secrets and variables → Actions → the
    `VITE_SUPABASE_URL` secret
12. Your local `apps/web/.env`

No code change: nothing in `src/` hardcodes the host.

### 2f. Rebuild the Android app

13. The APK and AAB bake `VITE_SUPABASE_URL` in at build time, so installed
    builds keep talking to the old host until rebuilt. Run the **Android
    release bundle** workflow with a new version name, and the debug workflow
    for testing.

### Notes

- **Nobody gets signed out.** `storageKey` is pinned in
  `apps/web/src/lib/supabase.js`; supabase-js would otherwise derive it from
  the project URL and rename it, dropping every stored session.
- The old `*.supabase.co` host keeps working, so this is reversible: put the
  env var back and redeploy.
- Test in a private window — an existing session skips the screen you are
  trying to check.
