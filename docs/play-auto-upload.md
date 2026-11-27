# Automatic upload to Google Play

With this set up, pushing a change to `release/android-version` builds the app
**and** releases it to the **Internal testing** track — no downloading the
`.aab` and uploading it by hand. Promoting to Closed testing or production
stays a click in Play Console.

It needs one thing: a Google **service account** (a robot account) that Play
lets release to testing tracks, and its key stored as a GitHub secret.

## 1. Create the service account (Google Cloud, ~5 min)

1. Go to **console.cloud.google.com**, signed in with the Google account that
   owns the Play developer account.
2. Top bar → project picker → pick an existing project (the one used for
   Google sign-in is fine) or **New project** → "WhatsOn".
3. Search bar → **"Google Play Android Developer API"** → **Enable**.
4. Menu → **IAM & Admin → Service Accounts → + Create service account**
   - Name: `play-uploader` → **Create and continue**
   - Skip the role and user steps → **Done**
5. Click the new account → **Keys** tab → **Add key → Create new key → JSON →
   Create**. A `.json` file downloads. **Treat it like a password.**
6. Copy the account's email (looks like
   `play-uploader@your-project.iam.gserviceaccount.com`).

## 2. Give it access in Play Console (~3 min)

1. **play.google.com/console** → top right **Manage account** →
   **Users and permissions**. (Or the left sidebar's people icon, or
   `https://play.google.com/console/u/0/developers/8545655294399292870/users-and-permissions`.)
2. **Invite new users** → paste the service account email.
3. **App permissions** tab → **Add app** → **WhatsOn?** → tick:
   - **View app information (read-only)**
   - **Release apps to testing tracks**
   - (not production — that stays with you)
4. **Invite user** → confirm. No email is involved; it is active at once,
   though Google can take up to a day to recognise a brand-new account.

## 3. Store the key in GitHub (~2 min)

1. Open the downloaded `.json` file in Notepad → **Ctrl+A, Ctrl+C**.
2. GitHub → repo → **Settings → Secrets and variables → Actions → Secrets →
   New repository secret**
   - Name: `PLAY_SERVICE_ACCOUNT_JSON`
   - Value: paste the whole file
3. Delete the `.json` from Downloads (it is in GitHub now; Google can issue a
   new one any time).

## Then

Tell Claude, which bumps `release/android-version` and pushes. The run's
summary says "Uploaded to Play → Internal testing".

**If the upload fails with "Only releases with status draft may be created on
draft app"**: the store listing has not been reviewed yet. GitHub → Settings →
Secrets and variables → Actions → **Variables** → new variable
`PLAY_RELEASE_STATUS` = `draft`. Releases then arrive as drafts and you press
**Roll out** in Play Console. Delete the variable once the listing is approved.

**If it fails with "The caller does not have permission"**: step 2 has not
taken effect yet (wait a few hours), or the account was given access without
the WhatsOn? app ticked.
