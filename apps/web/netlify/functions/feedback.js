// "Send feedback" from the app or website: saved to the feedback table, then
// emailed to hello@ so it is seen without opening /admin.
//
// The row is inserted *as the signed-in user* (their own token), so the
// database decides who sent it and applies its rate limit — this function
// cannot be used to post feedback as someone else. The email is best effort:
// once the row is saved, the feedback is not lost even if Resend is down.
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { sendEmail, layout, para, esc, SITE, STAFF_INBOX } from '../lib/email.js'

const log = (...a) => console.log('[feedback]', ...a)

// The apps call this from their own origin, not whatsonapp.uk.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
}
const reply = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json', ...CORS }, body: JSON.stringify(body) })

const KIND = { problem: 'Something’s not working', idea: 'Idea', other: 'Other' }
const clip = (s, n) => (typeof s === 'string' ? s.slice(0, n) : null)

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' }
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST' })
  const token = (event.headers.authorization || '').replace(/^Bearer /i, '')
  if (!token) return reply(401, { error: 'Please sign in to send feedback.' })

  let body
  try { body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body) }
  catch { return reply(400, { error: 'Bad request body' }) }

  const message = clip(body.message, 2000)?.trim()
  if (!message) return reply(400, { error: 'Please write a message first.' })
  const row = {
    kind: KIND[body.kind] ? body.kind : 'other',
    message,
    app_version: clip(body.appVersion, 100),
    page: clip(body.page, 200),
    device: clip(body.device, 300),
  }

  const asUser = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: auth } = await asUser.auth.getUser(token)
  if (!auth?.user) return reply(401, { error: 'Please sign in again.' })

  // No .select(): users may add feedback but not read it back.
  const { error } = await asUser.from('feedback').insert(row)
  if (error) {
    log('refused:', error.code, error.message)
    const status = error.code === 'P0020' ? 429 : error.code === '42501' ? 401 : 400
    return reply(status, { error: error.code === 'P0020' ? error.message : 'Could not send that. Please try again.' })
  }

  const email = auth.user.email
  try {
    await sendEmail({
      to: STAFF_INBOX,
      replyTo: email || undefined,
      subject: `Feedback (${KIND[row.kind]}): ${message.slice(0, 60)}${message.length > 60 ? '…' : ''}`,
      html: layout({
        heading: KIND[row.kind],
        body: para(esc(message).replace(/\n/g, '<br>')) +
              para(`<span style="font-size:13px;color:#8888aa">From ${esc(email || 'unknown')}<br>` +
                   `Version: ${esc(row.app_version || '—')}<br>Screen: ${esc(row.page || '—')}<br>` +
                   `Device: ${esc(row.device || '—')}</span>`),
        button: { href: `${SITE}/admin`, label: 'See all feedback' },
      }),
      text: `${KIND[row.kind]} from ${email}:\n\n${message}\n\nVersion: ${row.app_version}\nScreen: ${row.page}\nDevice: ${row.device}`,
    })
  } catch (err) {
    log('saved but not emailed:', err.message)
  }
  return reply(200, { ok: true })
}
