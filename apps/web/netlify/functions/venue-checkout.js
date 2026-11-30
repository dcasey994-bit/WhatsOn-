// Opens Stripe Checkout to activate a venue.
//
// A new venue ('pending') gets a subscription with a 365-day free trial: the
// card is taken now, nothing is charged for a year, and Stripe charges £20 a
// month after that unless it is cancelled. Stripe holds the trial and sends the
// reminder before it ends; the webhook mirrors the result into the venue.
//
// A venue whose subscription ended ('archived') can come back, but without a
// second free year — the trial is offered once per venue.
//
// Web only. The apps never call this: Apple and Google do not allow an app to
// send people to outside payment for a subscription. A venue created in the
// app is emailed a link to this flow on the website instead (venue-setup-email).
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { createVenueCheckout } from '../lib/venueCheckout.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

const log = (...args) => console.log('[venue-checkout]', ...args)
const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

async function isAdmin(venue, userId) {
  if (venue.user_id === userId) return true
  const { data, error } = await supabase
    .from('venue_members').select('role')
    .eq('venue_id', venue.id).eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data?.role === 'admin'
}

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST' })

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
    if (authErr || !auth?.user) return reply(401, { error: 'Not signed in' })
    const user = auth.user

    const { data: venue, error: vErr } = await supabase
      .from('venues')
      .select('id, name, user_id, subscription_status, stripe_customer_id, stripe_subscription_id, is_demo')
      .eq('id', venueId).maybeSingle()
    if (vErr) throw vErr
    if (!venue) return reply(404, { error: 'Venue not found' })
    if (!await isAdmin(venue, user.id)) return reply(403, { error: 'Only a venue admin can activate it' })
    if (venue.is_demo) return reply(400, { error: 'Demo venues do not need activating' })
    if (venue.stripe_subscription_id && venue.subscription_status !== 'archived') {
      return reply(409, { error: 'This venue is already set up — use Manage subscription to change it' })
    }

    const { url, firstTime } = await createVenueCheckout(venue, user.email)

    log('checkout for venue', venue.id, `(${venue.name})`, firstTime ? 'with free year' : 'reactivation, no trial')
    return reply(200, { url })
  } catch (err) {
    log('ERROR:', err.type || err.name, '-', err.message)
    if (err.type?.startsWith('Stripe') || err.message?.includes('STRIPE_PRICE_ID')) {
      return reply(502, { error: `Stripe: ${err.message}` })
    }
    return reply(500, { error: 'Could not start activation' })
  }
}
