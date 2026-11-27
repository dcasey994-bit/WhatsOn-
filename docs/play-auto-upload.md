# Automatic upload to Google Play

With this set up, pushing a change to `release/android-version` builds the app
**and** releases it to the **Internal testing** track — no downloading the
`.aab` and uploading it by hand. Promoting to Closed testing or production
stays a click in Play Console.

**No key file.** Google blocks service-account keys on new Cloud accounts
("Secure by Default"), and rightly: a key is a password that never expires.
Instead Google is told to trust *this GitHub repository's workflows* directly
(Workload Identity Federation). Nothing secret is stored in GitHub — the two
values it needs are plain variables.

## 1. Google Cloud: one paste into Cloud Shell (~5 min)

1. Go to **console.cloud.google.com**, signed in with the Google account that
   owns the Play developer account. Pick the project in the top bar (any of
   yours, e.g. the one used for Google sign-in).
2. Click the **Cloud Shell** icon (`>_`, top right). A terminal opens at the
   bottom of the page. Click **Authorize** if asked.
3. Paste all of this and press Enter:

```bash
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
REPO=dcasey994-bit/WhatsOn-
SA=play-uploader@$PROJECT_ID.iam.gserviceaccount.com

gcloud services enable androidpublisher.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

gcloud iam service-accounts create play-uploader --display-name="Play uploader (GitHub)" 2>/dev/null || echo "service account already exists"

gcloud iam workload-identity-pools create github --location=global --display-name="GitHub" 2>/dev/null || echo "pool already exists"

gcloud iam workload-identity-pools providers create-oidc whatson \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository=='$REPO'" 2>/dev/null || echo "provider already exists"

gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" >/dev/null

echo
echo "PLAY_WIF_PROVIDER    = projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/whatson"
echo "PLAY_SERVICE_ACCOUNT = $SA"
```

4. The last two lines it prints are what GitHub needs. Keep the tab open.

The `attribute-condition` line is the lock: only workflows in
`dcasey994-bit/WhatsOn-` can sign in as this account.

## 2. Play Console: let the account release to testing (~3 min)

1. **play.google.com/console** → top right **Manage account** →
   **Users and permissions** (direct:
   `https://play.google.com/console/u/0/developers/8545655294399292870/users-and-permissions`).
2. **Invite new users** → paste the **PLAY_SERVICE_ACCOUNT** email.
3. **App permissions** tab → **Add app** → **WhatsOn?** → tick:
   - **View app information (read-only)**
   - **Release apps to testing tracks**
   - (not production — that stays with you)
4. **Invite user** → confirm. It is active at once, though Google can take up
   to a day to recognise a brand-new account.

## 3. GitHub: two variables (~2 min)

GitHub → repo → **Settings → Secrets and variables → Actions → Variables**
tab (not Secrets) → **New repository variable**, twice:

| Name | Value |
|---|---|
| `PLAY_WIF_PROVIDER` | the `projects/…/providers/whatson` line from step 1 |
| `PLAY_SERVICE_ACCOUNT` | the `play-uploader@…` email from step 1 |

## Then

Tell Claude, which bumps `release/android-version` and pushes. The run's
summary says "Uploaded to Play → Internal testing".

**"Only releases with status draft may be created on draft app"**: the store
listing has not been reviewed yet. Add a third variable `PLAY_RELEASE_STATUS` =
`draft`; releases then arrive as drafts and you press **Roll out** in Play
Console. Delete the variable once the listing is approved.

**"The caller does not have permission" (403)**: step 2 has not taken effect
yet (wait a few hours), or WhatsOn? was not ticked under App permissions.

**"Permission 'iam.serviceAccounts.getAccessToken' denied"**: the
`add-iam-policy-binding` line in step 1 did not run — paste it again.
