// Tells WhatsOn? staff a venue is waiting for review. Called by the app right
// after a venue is created (or resubmitted after a rejection).
//
// The caller must be on that venue's team, and the venue must actually be
// waiting — so this cannot be used to send staff arbitrary email.
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { sendEmail, layout, para, esc, SITE, STAFF_INBOX } from '../lib/email.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const log = (...a) => console.log('[venue-submitted]', ...a)

// The apps call this from their own origin, not whatsonapp.uk.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
}
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json', ...CORS }, body: JSON.stringify(body) })

const ROLE = { owner: 'Owner', manager: 'Manager', staff: 'Works there', promoter: 'Promoter / events', other: 'Other' }

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' }
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST' })
  const token = (event.headers.authorization || '').replace(/^Bearer /i, '')
  if (!token) return reply(401, { error: 'Not signed in' })

  let venueId
  try { ({ venueId } = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body)) }
  catch { return reply(400, { error: 'Bad request body' }) }

  try {
    const { data: auth } = await supabase.auth.getUser(token)
    if (!auth?.user) return reply(401, { error: 'Not signed in' })

    const { data: member } = await supabase.from('venue_members').select('role')
      .eq('venue_id', venueId).eq('user_id', auth.user.id).maybeSingle()
    if (!member) return reply(403, { error: 'Not your venue' })

    const { data: v } = await supabase.from('venues')
      .select('name, address, type, phone, website, review_status, submitter_role, is_demo')
      .eq('id', venueId).maybeSingle()
    if (!v || v.is_demo || v.review_status !== 'pending') return reply(200, { skipped: true })

    await sendEmail({
      to: STAFF_INBOX,
      replyTo: auth.user.email,
      subject: `New venue to review: ${v.name}`,
      html: layout({
        heading: `New venue to review`,
        body: para(`<strong style="color:#fff">${esc(v.name)}</strong> (${esc(v.type || 'venue')})<br>${esc(v.address)}`) +
              para(`Submitted by ${esc(auth.user.email)}${v.submitter_role ? ` — ${esc(ROLE[v.submitter_role] || v.submitter_role)}` : ''}<br>` +
                   `Phone: ${esc(v.phone || '—')} · Website: ${esc(v.website || '—')}`),
        button: { href: `${SITE}/admin`, label: 'Review it' },
      }),
      text: `New venue to review: ${v.name}, ${v.address}. Submitted by ${auth.user.email}. Review it: ${SITE}/admin`,
    })
    log('notified staff about', venueId, `(${v.name})`)
    return reply(200, { ok: true })
  } catch (err) {
    log('ERROR:', err.message)
    return reply(500, { error: 'Could not notify staff' })
  }
}
