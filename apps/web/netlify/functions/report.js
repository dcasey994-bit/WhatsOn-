// "Report" on an event or venue: saved to the reports table, then emailed to
// hello@ so it is acted on quickly (the Terms promise action within 24 hours).
//
// Like `feedback`, the row is inserted *as the signed-in user* (their own
// token), so the database fills in who sent it and what was reported, and
// applies its rate limit. The email is best effort: once the row is saved, the
// report is not lost even if Resend is down — it is in /admin → Reports.
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { sendEmail, layout, para, esc, SITE, STAFF_INBOX } from '../lib/email.js'

const log = (...a) => console.log('[report]', ...a)

// The apps call this from their own origin, not whatsonapp.uk.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
}
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json', ...CORS }, body: JSON.stringify(body) })

const REASON = {
  offensive: 'Offensive or inappropriate',
  misleading: 'Wrong or misleading',
  spam: 'Spam or not a real event',
  other: 'Something else',
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' }
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST' })
  const token = (event.headers.authorization || '').replace(/^Bearer /i, '')
  if (!token) return reply(401, { error: 'Please sign in to report this.' })

  let body
  try { body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body) }
  catch { return reply(400, { error: 'Bad request body' }) }

  const eventId = UUID.test(body.eventId || '') ? body.eventId : null
  const venueId = UUID.test(body.venueId || '') ? body.venueId : null
  if (!eventId && !venueId) return reply(400, { error: 'Nothing to report.' })
  const reason = REASON[body.reason] ? body.reason : null
  if (!reason) return reply(400, { error: 'Please choose a reason.' })
  const note = typeof body.note === 'string' ? body.note.slice(0, 1000).trim() : ''

  const asUser = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth } = await asUser.auth.getUser(token)
  if (!auth?.user) return reply(401, { error: 'Please sign in again.' })

  // An event report names only the event; the database works out its venue.
  const row = eventId ? { event_id: eventId, reason, note } : { venue_id: venueId, reason, note }
  // No .select(): users may send reports but not read them back.
  const { error } = await asUser.from('reports').insert(row)
  if (error) {
    log('refused:', error.code, error.message)
    const status = error.code === 'P0020' ? 429 : error.code === '42501' ? 401 : error.code === 'P0002' ? 404 : 400
    const msg = error.code === 'P0020' || error.code === 'P0002' ? error.message : 'Could not send that. Please try again.'
    return reply(status, { error: msg })
  }

  // Names for the email, read with the reporter's own access (they could
  // see the page they reported, so they can read these).
  let eventName = null
  let venueName
  if (eventId) {
    const { data } = await asUser.from('events').select('name, venues(name)').eq('id', eventId).maybeSingle()
    eventName = data?.name || null
    venueName = data?.venues?.name || null
  } else {
    const { data } = await asUser.from('venues').select('name').eq('id', venueId).maybeSingle()
    venueName = data?.name || null
  }
  const what = eventId ? `${eventName || 'An event'}${venueName ? ` at ${venueName}` : ''}` : (venueName || 'A venue')
  const link = eventId ? `${SITE}/event/${eventId}` : `${SITE}/venue/${venueId}`
  const email = auth.user.email

  try {
    await sendEmail({
      to: STAFF_INBOX,
      replyTo: email || undefined,
      subject: `Report (${REASON[reason]}): ${what}`,
      html: layout({
        heading: `Reported: ${esc(what)}`,
        body: para(`<strong>${esc(REASON[reason])}</strong>`) +
              (note ? para(esc(note).replace(/\n/g, '<br>')) : '') +
              para(`<a href="${esc(link)}">Open what was reported</a>`) +
              para(`<span style="font-size:13px;color:#8888aa">From ${esc(email || 'unknown')}. ` +
                   'Our Terms promise action within 24 hours: remove it, or close the report in /admin.</span>'),
        button: { href: `${SITE}/admin`, label: 'See all reports' },
      }),
      text: `Reported: ${what}\nReason: ${REASON[reason]}\n${note ? `\n${note}\n` : ''}\n${link}\n\nFrom ${email}. Act within 24 hours: ${SITE}/admin`,
    })
  } catch (err) {
    log('saved but not emailed:', err.message)
  }
  return reply(200, { ok: true })
}
