// The setup email's button: GET /.netlify/functions/activate?v=<venue>&e=<expiry>&s=<signature>
//
// A valid, unexpired link goes straight to Stripe Checkout for that venue — no
// website, no sign-in — prefilled with the venue owner's email. Anything else
// (expired, tampered, already live, Stripe unavailable) falls back to the
// venue's page on the website, which asks them to sign in and then carries on
// to Stripe itself (?activate=1).
//
// ESM, not CommonJS — apps/web/package.json sets "type": "module".
import { createClient } from '@supabase/supabase-js'
import { createVenueCheckout, checkActivationLink, SITE } from '../lib/venueCheckout.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const log = (...args) => console.log('[activate]', ...args)
const go = url => ({ statusCode: 303, headers: { location: url, 'cache-control': 'no-store' }, body: '' })

export const handler = async (event) => {
  const q = event.queryStringParameters || {}
  const venuePage = q.v ? `${SITE}/manage/venues/${encodeURIComponent(q.v)}` : `${SITE}/manage/venues`

  let check
  try {
    check = checkActivationLink(q)
  } catch (err) {
    log('ERROR checking link:', err.message)
    return go(`${venuePage}?activate=1`)
  }
  if (check !== 'ok') {
    log(check, 'link for venue', q.v)
    return go(check === 'expired' ? `${venuePage}?activate=1` : `${SITE}/manage/venues`)
  }

  try {
    const { data: venue, error } = await supabase
      .from('venues')
      .select('id, name, user_id, subscription_status, stripe_customer_id, stripe_subscription_id, is_demo')
      .eq('id', q.v).maybeSingle()
    if (error) throw error
    if (!venue) return go(`${SITE}/manage/venues`)

    // Already live, or a demo: nothing to pay for — just show the venue.
    const needsCard = !venue.is_demo &&
      (venue.subscription_status === 'pending' ||
       (venue.subscription_status === 'archived'))
    if (!needsCard) return go(venuePage)

    const { data: owner } = await supabase.from('profiles').select('email').eq('id', venue.user_id).maybeSingle()
    const { url, firstTime } = await createVenueCheckout(venue, owner?.email)
    log('one-tap checkout for venue', venue.id, `(${venue.name})`, firstTime ? 'with free year' : 'reactivation')
    return go(url)
  } catch (err) {
    log('ERROR:', err.type || err.name, '-', err.message)
    return go(`${venuePage}?activate=1`)
  }
}
