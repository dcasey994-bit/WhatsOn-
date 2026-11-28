# Sign-in emails from whatsonapp.uk

Supabase's built-in sender is for setting up only: it sends a handful of
emails an hour, from `noreply@mail.app.supabase.io`, and often lands in spam.
Real users need custom SMTP. We use **Resend** (free: 3,000 emails a month,
100 a day) sending as `hello@whatsonapp.uk` / `no-reply@whatsonapp.uk`.

**Done 28 Nov 2026.** Resend domain `whatsonapp.uk` (Ireland, eu-west-1),
verified via Resend's Cloudflare auto-configure; a sending-only API key named
"Supabase" is the SMTP password. Templates below are live.

If a template change seems ignored, wait a minute or two: Supabase takes a
moment to pick up a saved template.

## Supabase SMTP settings

Authentication → Emails → SMTP Settings → Enable custom SMTP

| Field | Value |
|---|---|
| Sender email | `no-reply@whatsonapp.uk` |
| Sender name | `WhatsOn?` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | the Resend API key (never in this repo or chat) |

Then Authentication → Rate Limits → **Rate limit for sending emails**: 30/hour
is Supabase's default once custom SMTP is on; raise to 100 if sign-ups queue.

## Templates

Authentication → Emails → Templates. Each has a Subject and a Body (HTML).

### Confirm signup

Subject:
```
Confirm your WhatsOn? account
```

Body:
```html
<div style="background:#0f0f14;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#1a1a24;border:1px solid #2a2a38;border-radius:14px;padding:32px 28px;color:#ffffff">
    <div style="font-size:28px;font-weight:900;letter-spacing:-0.5px;margin-bottom:24px"><span style="color:#00ff88">Whats</span><span style="color:#ffffff">On</span><span style="color:#00ff88">?</span></div>
    <h1 style="font-size:20px;margin:0 0 12px">Confirm your email</h1>
    <p style="font-size:15px;line-height:1.5;color:#c9c9d6;margin:0 0 24px">Tap the button to finish creating your account and start saving what's on near you.</p>
    <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#00ff88;color:#0f0f14;font-weight:800;font-size:15px;text-decoration:none;padding:14px 24px;border-radius:10px">Confirm my email</a>
    <p style="font-size:12px;line-height:1.5;color:#8888aa;margin:24px 0 0">Didn't sign up? You can ignore this email.</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#555570;margin:16px 0 0">WhatsOn? · Live events in Clapham, Balham &amp; Tooting · <a href="https://whatsonapp.uk" style="color:#8888aa">whatsonapp.uk</a></p>
</div>
```

### Reset password

The button links to our own `/reset-password` page with a one-time
`token_hash`, not `{{ .ConfirmationURL }}`: Supabase's default link only works
in the browser that asked for the reset, and people ask from the app and open
the email elsewhere. `ResetPasswordPage.jsx` exchanges the token.

Subject:
```
Reset your WhatsOn? password
```

Body:
```html
<div style="background:#0f0f14;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#1a1a24;border:1px solid #2a2a38;border-radius:14px;padding:32px 28px;color:#ffffff">
    <div style="font-size:28px;font-weight:900;letter-spacing:-0.5px;margin-bottom:24px"><span style="color:#00ff88">Whats</span><span style="color:#ffffff">On</span><span style="color:#00ff88">?</span></div>
    <h1 style="font-size:20px;margin:0 0 12px">Reset your password</h1>
    <p style="font-size:15px;line-height:1.5;color:#c9c9d6;margin:0 0 24px">Someone asked to reset the password for this account. If it was you, tap the button to choose a new one.</p>
    <a href="https://whatsonapp.uk/reset-password?token_hash={{ .TokenHash }}&type=recovery" style="display:inline-block;background:#00ff88;color:#0f0f14;font-weight:800;font-size:15px;text-decoration:none;padding:14px 24px;border-radius:10px">Choose a new password</a>
    <p style="font-size:12px;line-height:1.5;color:#8888aa;margin:24px 0 0">Didn't ask for this? Ignore this email and your password stays the same.</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#555570;margin:16px 0 0">WhatsOn? · Live events in Clapham, Balham &amp; Tooting · <a href="https://whatsonapp.uk" style="color:#8888aa">whatsonapp.uk</a></p>
</div>
```

### Change email address

Subject:
```
Confirm your new email for WhatsOn?
```

Body:
```html
<div style="background:#0f0f14;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#1a1a24;border:1px solid #2a2a38;border-radius:14px;padding:32px 28px;color:#ffffff">
    <div style="font-size:28px;font-weight:900;letter-spacing:-0.5px;margin-bottom:24px"><span style="color:#00ff88">Whats</span><span style="color:#ffffff">On</span><span style="color:#00ff88">?</span></div>
    <h1 style="font-size:20px;margin:0 0 12px">Confirm your new email</h1>
    <p style="font-size:15px;line-height:1.5;color:#c9c9d6;margin:0 0 24px">Tap the button to start using {{ .NewEmail }} for your WhatsOn? account.</p>
    <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#00ff88;color:#0f0f14;font-weight:800;font-size:15px;text-decoration:none;padding:14px 24px;border-radius:10px">Confirm new email</a>
    <p style="font-size:12px;line-height:1.5;color:#8888aa;margin:24px 0 0">Didn't ask for this? Ignore this email and nothing changes.</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#555570;margin:16px 0 0">WhatsOn? · Live events in Clapham, Balham &amp; Tooting · <a href="https://whatsonapp.uk" style="color:#8888aa">whatsonapp.uk</a></p>
</div>
```
