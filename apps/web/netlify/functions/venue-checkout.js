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
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const SITE = process.env.VITE_SITE_URL || 'https://whatsonapp.uk'
const TRIAL_DAYS = 365   // must agree with the Terms page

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

// The £20/month price. STRIPE_PRICE_ID wins when set; otherwise the one
// active £20 GBP monthly price on the account — the one the old Payment Link
// sells — so nothing needs configuring for the common case. Two candidates is
// ambiguous, and guessing would put venues on the wrong product.
let cachedPrice = null
async function monthlyPrice() {
  if (process.env.STRIPE_PRICE_ID) return process.env.STRIPE_PRICE_ID
  if (cachedPrice) return cachedPrice
  const { data } = await stripe.prices.list({ active: true, type: 'recurring', currency: 'gbp', limit: 100 })
  const matches = data.filter(p => p.unit_amount === 2000 && p.recurring?.interval === 'month' && p.recurring?.interval_count === 1)
  if (matches.length !== 1) {
    throw new Error(`Expected one active £20/month price in Stripe, found ${matches.length}. Set STRIPE_PRICE_ID in Netlify.`)
  }
  cachedPrice = matches[0].id
  return cachedPrice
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

    const firstTime = venue.subscription_status === 'pending'
    const price = await monthlyPrice()

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price, quantity: 1 }],
      client_reference_id: venue.id,
      metadata: { venue_id: venue.id },
      ...(venue.stripe_customer_id
        ? { customer: venue.stripe_customer_id }
        : { customer_email: user.email }),
      // Card taken now, even with a trial, so the year rolls into the paid
      // plan without anyone having to come back.
      payment_method_collection: 'always',
      subscription_data: {
        metadata: { venue_id: venue.id },
        ...(firstTime && { trial_period_days: TRIAL_DAYS }),
      },
      custom_text: {
        submit: {
          message: firstTime
            ? `${venue.name} is free for 12 months. You won't be charged today, and you can cancel any time before the free year ends and never pay.`
            : `${venue.name} will be back on WhatsOn? as soon as this goes through.`,
        },
      },
      success_url: `${SITE}/manage/venues/${venue.id}?activated=1`,
      cancel_url: `${SITE}/manage/venues/${venue.id}?activation=cancelled`,
    })

    log('checkout for venue', venue.id, `(${venue.name})`, firstTime ? `with ${TRIAL_DAYS}-day trial` : 'reactivation, no trial')
    return reply(200, { url: session.url })
  } catch (err) {
    log('ERROR:', err.type || err.name, '-', err.message)
    if (err.type?.startsWith('Stripe') || err.message?.includes('STRIPE_PRICE_ID')) {
      return reply(502, { error: `Stripe: ${err.message}` })
    }
    return reply(500, { error: 'Could not start activation' })
  }
}
