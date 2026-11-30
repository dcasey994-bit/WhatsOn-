// Emails a venue's admin the link to activate it on the website.
//
// The apps cannot open a payment page (Apple and Google forbid steering to
// outside payment for subscriptions), so a venue created in the app is saved
// as 'pending' and this sends the link instead. The email, not the app, is
// what points at the website; the app itself never shows a price or a
// payment button.
//
// Sent through Resend, as the sign-in emails are. Needs RESEND_API_KEY in
// Netlify (a sending-only key for whatsonapp.uk).
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { activationLink } from '../lib/venueCheckout.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const SITE = process.env.VITE_SITE_URL || 'https://whatsonapp.uk'

const log = (...args) => console.log('[venue-setup-email]', ...args)
// The apps call this from their own origin (capacitor://localhost on iOS,
// https://localhost on Android), not whatsonapp.uk, so the browser asks first.
// Any origin is fine: the caller still has to prove who they are with their
// Supabase token, and the email only ever goes to that account's address.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
}
const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'content-type': 'application/json', ...CORS },
  body: JSON.stringify(body),
})

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function emailHtml(venueName, link) {
  return `<div style="background:#0f0f14;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#1a1a24;border:1px solid #2a2a38;border-radius:14px;padding:32px 28px;color:#ffffff">
    <div style="font-size:28px;font-weight:900;letter-spacing:-0.5px;margin-bottom:24px"><span style="color:#00ff88">Whats</span><span style="color:#ffffff">On</span><span style="color:#00ff88">?</span></div>
    <h1 style="font-size:20px;margin:0 0 12px">Put ${esc(venueName)} on the map</h1>
    <p style="font-size:15px;line-height:1.5;color:#c9c9d6;margin:0 0 12px">Your venue is saved. One last step to go live: add a card with Stripe to start your <strong style="color:#ffffff">12 months free</strong>.</p>
    <p style="font-size:15px;line-height:1.5;color:#c9c9d6;margin:0 0 24px">Nothing is charged today. After the free year it's £20 a month, and you can cancel any time before then and never pay.</p>
    <a href="${link}" style="display:inline-block;background:#00ff88;color:#0f0f14;font-weight:800;font-size:15px;text-decoration:none;padding:14px 24px;border-radius:10px">Start my free year</a>
    <p style="font-size:12px;line-height:1.5;color:#8888aa;margin:24px 0 0">The button opens Stripe's secure checkout. It works for 7 days — after that, tap "Email me the link" in the app for a fresh one.</p>
  </div>
  <p style="text-align:center;font-size:12px;color:#555570;margin:16px 0 0">WhatsOn? · Local live events! · <a href="${SITE}" style="color:#8888aa">whatsonapp.uk</a></p>
</div>`
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' }
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST' })
  if (!process.env.RESEND_API_KEY) {
    log('RESEND_API_KEY is not set')
    return reply(503, { error: 'Email is not set up yet' })
  }

  const token = (event.headers.authorization || '').replace(/^Bearer /i, '')
  if (!token) return reply(401, { error: 'Not signed in' })

  let venueId
  try {
    ({ venueId } = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body))
  } catch {
    return reply(400, { error: 'Bad request body' })
  }
  if (!venueId) return reply(400, { error: 'Missing venueId' })

  try {
    const { data: auth, error: authErr } = await supabase.auth.getUser(token)
    if (authErr || !auth?.user?.email) return reply(401, { error: 'Not signed in' })
    const user = auth.user

    const { data: venue, error: vErr } = await supabase
      .from('venues').select('id, name, user_id, subscription_status')
      .eq('id', venueId).maybeSingle()
    if (vErr) throw vErr
    if (!venue) return reply(404, { error: 'Venue not found' })

    const { data: member } = await supabase
      .from('venue_members').select('role')
      .eq('venue_id', venue.id).eq('user_id', user.id).maybeSingle()
    if (venue.user_id !== user.id && member?.role !== 'admin') {
      return reply(403, { error: 'Only a venue admin can activate it' })
    }
    // Only for venues waiting to go live — this is not a general mailer.
    if (!['pending', 'archived'].includes(venue.subscription_status)) {
      return reply(409, { error: 'This venue is already live' })
    }

    // One tap from the email to Stripe: no website, no sign-in (activate.js).
    const link = activationLink(venue.id)
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: 'WhatsOn? <no-reply@whatsonapp.uk>',
        reply_to: 'hello@whatsonapp.uk',
        to: [user.email],
        subject: `Put ${venue.name} on the map — 12 months free`,
        html: emailHtml(venue.name, link),
        text: `Your venue ${venue.name} is saved. Add a card with Stripe to start your 12 months free — nothing is charged today, then £20 a month, cancel any time before the year ends and never pay.\n\n${link}\n\nThe link works for 7 days.`,
      }),
    })
    if (!res.ok) {
      log('Resend refused:', res.status, await res.text())
      return reply(502, { error: 'Could not send the email' })
    }
    log('sent setup link for venue', venue.id, 'to', user.email)
    return reply(200, { sentTo: user.email })
  } catch (err) {
    log('ERROR:', err.message)
    return reply(500, { error: 'Could not send the email' })
  }
}
