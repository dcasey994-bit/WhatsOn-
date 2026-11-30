// Approve or reject a venue, then tell the venue by email. Website only.
//
// The decision itself is made by staff_review_venue() in the database, called
// *as the signed-in staff member* (their own token, not the service role), so
// the database's checks apply in full: they must be on the staff list and
// signed in with their second factor. This function cannot approve anything
// the database would refuse.
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { sendEmail, layout, para, esc, SITE } from '../lib/email.js'

const log = (...a) => console.log('[staff-review]', ...a)
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST' })
  const token = (event.headers.authorization || '').replace(/^Bearer /i, '')
  if (!token) return reply(401, { error: 'Not signed in' })

  let venueId, decision, note
  try { ({ venueId, decision, note } = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body)) }
  catch { return reply(400, { error: 'Bad request body' }) }

  // Acting as the caller: every check in staff_review_venue() applies.
  const asStaff = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await asStaff.rpc('staff_review_venue', { vid: venueId, decision, note: note || null })
  if (error) {
    log('refused:', error.code, error.message)
    const status = error.code === '42501' ? 403 : error.code === 'P0010' ? 401 : 400
    return reply(status, { error: error.message, code: error.code })
  }

  const row = Array.isArray(data) ? data[0] : data
  let emailed = false
  if (row?.submitter_email) {
    try {
      const approved = decision === 'approved'
      await sendEmail({
        to: row.submitter_email,
        subject: approved ? `${row.venue_name} is live on WhatsOn?` : `${row.venue_name}: we couldn't approve it yet`,
        html: approved
          ? layout({
              heading: `${esc(row.venue_name)} is live!`,
              body: para(`We've checked your venue and it's now on the WhatsOn? map. Any events you've added are showing, and new ones appear straight away.`) +
                    para(`Tip: venues with a cover photo and a line about themselves get far more attention.`),
              button: { href: `${SITE}/manage/venues/${venueId}`, label: 'Open your venue' },
            })
          : layout({
              heading: `We couldn't approve ${esc(row.venue_name)} yet`,
              body: para(`Here's why:`) +
                    `<p style="font-size:15px;line-height:1.5;color:#ffffff;margin:0 0 12px;padding:12px 14px;background:#0f0f14;border-radius:10px">${esc(note)}</p>` +
                    para(`Update your venue's details and press <strong style="color:#fff">Resubmit for review</strong> on its page, or just reply to this email.`),
              button: { href: `${SITE}/manage/venues/${venueId}`, label: 'Update your venue' },
            }),
        text: approved
          ? `${row.venue_name} is live on WhatsOn? — ${SITE}/manage/venues/${venueId}`
          : `We couldn't approve ${row.venue_name} yet: ${note}\n\nUpdate it and resubmit: ${SITE}/manage/venues/${venueId}`,
      })
      emailed = true
    } catch (err) {
      log('decision saved, email failed:', err.message)
    }
  }
  log(decision, venueId, `(${row?.venue_name})`, emailed ? 'emailed' : 'not emailed')
  return reply(200, { ok: true, emailed })
}
