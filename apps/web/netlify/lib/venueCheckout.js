// Shared by the venue-checkout and activate functions: Stripe Checkout for a
// venue, and the signed one-tap links the setup email carries.
//
// Lives outside netlify/functions so Netlify does not deploy it as a function
// of its own; each function bundles it in.
import crypto from 'node:crypto'
import Stripe from 'stripe'

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
export const SITE = process.env.VITE_SITE_URL || 'https://whatsonapp.uk'
export const TRIAL_DAYS = 365   // must agree with the Terms page

// The £20/month price. STRIPE_PRICE_ID wins when set; otherwise the one
// active £20 GBP monthly price on the account. Two candidates is ambiguous,
// and guessing would put venues on the wrong product.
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

// A Stripe Checkout Session that activates `venue`. A pending venue gets the
// free year; an archived one comes back without a second. `email` prefills
// the checkout when the venue has no Stripe customer yet.
export async function createVenueCheckout(venue, email) {
  const firstTime = venue.subscription_status === 'pending'
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: await monthlyPrice(), quantity: 1 }],
    client_reference_id: venue.id,
    metadata: { venue_id: venue.id },
    ...(venue.stripe_customer_id
      ? { customer: venue.stripe_customer_id }
      : email ? { customer_email: email } : {}),
    // Card taken now, even with a trial, so the year rolls into the paid plan
    // without anyone having to come back.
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
  return { url: session.url, firstTime }
}

// ── One-tap links ────────────────────────────────────────────────────────────
// The setup email's button goes straight to Stripe without signing in. The
// link names one venue and an expiry, signed so it cannot be altered or made
// up. All it can do is open checkout for that venue — someone holding a
// forwarded copy could at most pay for it themselves.
//
// The signing key is ACTIVATION_LINK_SECRET if set, else the Stripe webhook
// secret Netlify already holds (rotating it just expires outstanding links).
const LINK_DAYS = 7

function linkKey() {
  const k = process.env.ACTIVATION_LINK_SECRET || process.env.STRIPE_WEBHOOK_SECRET
  if (!k) throw new Error('No key to sign activation links with')
  return k
}

function sign(venueId, exp) {
  return crypto.createHmac('sha256', linkKey()).update(`activate:${venueId}:${exp}`).digest('base64url')
}

export function activationLink(venueId) {
  const exp = Math.floor(Date.now() / 1000) + LINK_DAYS * 86400
  const q = new URLSearchParams({ v: venueId, e: String(exp), s: sign(venueId, exp) })
  return `${SITE}/.netlify/functions/activate?${q}`
}

// 'ok' | 'expired' | 'invalid'
export function checkActivationLink({ v, e, s }) {
  if (!v || !e || !s) return 'invalid'
  const expected = Buffer.from(sign(v, e))
  const given = Buffer.from(String(s))
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return 'invalid'
  return Number(e) * 1000 > Date.now() ? 'ok' : 'expired'
}
