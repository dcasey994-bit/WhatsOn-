import { useState, useEffect, useRef } from 'react'
import {
  getSubscriptionState, onStripeTrial, trialDaysLeft,
  startVenueActivation, emailVenueSetupLink, openBillingPortal, fetchVenueById,
} from '../data/eventsStore.js'
import { isNative } from '../lib/platform.js'
import './VenueBillingCard.css'

const fmtDate = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const yearFromToday = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d }

// The billing state of one venue, for its admins.
//
// pending   → not on the map yet. Web: start the free year on Stripe.
//             Apps: we email the link — no price, no payment button, because
//             Apple and Google forbid steering to outside payment.
// trialing  → free until a date; Stripe charges after that (web shows how
//             to manage it).
// active    → paying.
// archived  → off the map; web can reactivate.
//
// `arrival` says how the person got here: back from Stripe ('activated' /
// 'cancelled'), from the setup email ('from-email'), or straight after
// creating the venue in the app with the email already sent ('emailed').
export default function VenueBillingCard({ venue, onVenueChange, arrival, emailedTo }) {
  const state = getSubscriptionState(venue)
  const native = isNative()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sentTo, setSentTo] = useState(emailedTo || null)
  const [waiting, setWaiting] = useState(arrival === 'activated' && state === 'pending')

  // Back from Stripe: the webhook usually lands within a second or two, but
  // the page can beat it. Re-read the venue until it is live, then stop.
  useEffect(() => {
    if (!waiting) return
    let tries = 0
    const t = setInterval(async () => {
      tries++
      const fresh = await fetchVenueById(venue.id).catch(() => null)
      if (fresh && getSubscriptionState(fresh) !== 'pending') {
        onVenueChange(fresh)
        setWaiting(false)
        clearInterval(t)
      } else if (tries >= 10) {
        setWaiting(false)
        clearInterval(t)
      }
    }, 2000)
    return () => clearInterval(t)
  }, [waiting, venue.id, onVenueChange])

  // Arrived from the setup email (normally the email goes straight to Stripe;
  // this is the route when its link had expired): carry on to Stripe without
  // making them find and tap the button. Once only, and never in the apps.
  const autoStarted = useRef(false)
  useEffect(() => {
    if (arrival !== 'from-email' || state !== 'pending' || native || autoStarted.current) return
    autoStarted.current = true
    activate()
  }, [arrival, state, native])  // eslint-disable-line react-hooks/exhaustive-deps

  async function activate() {
    setBusy(true)
    setError(null)
    try {
      await startVenueActivation(venue)   // navigates away on success
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function sendEmail() {
    setBusy(true)
    setError(null)
    try {
      setSentTo(await emailVenueSetupLink(venue))
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  async function manage() {
    setBusy(true)
    setError(null)
    try {
      await openBillingPortal(venue)       // navigates away on success
    } catch (err) {
      setError(err.message || 'Could not open the billing portal.')
      setBusy(false)
    }
  }

  // ── Not live yet ────────────────────────────────────────────────────────
  if (state === 'pending') {
    if (waiting) {
      return (
        <div className="vb-card vb-pending">
          <p className="vb-title">Finishing off…</p>
          <p className="vb-text">Stripe has your card. {venue.name} goes live in a moment.</p>
        </div>
      )
    }
    if (native) {
      return (
        <div className="vb-card vb-pending">
          <p className="vb-title">Not on the map yet</p>
          <p className="vb-text">
            {sentTo
              ? <>We've emailed <strong>{sentTo}</strong> a link to finish setting up {venue.name}. Open it on any phone or computer — it only takes a minute.</>
              : <>To put {venue.name} on the map, finish setting up from the link we email you.</>}
          </p>
          <button className="vb-btn vb-btn-quiet" onClick={sendEmail} disabled={busy}>
            {busy ? 'Sending…' : sentTo ? 'Send the email again' : 'Email me the link'}
          </button>
          {error && <p className="vb-error">{error}</p>}
        </div>
      )
    }
    return (
      <div className={`vb-card vb-pending ${arrival === 'from-email' ? 'vb-highlight' : ''}`}>
        <p className="vb-title">Start your 12 months free</p>
        {arrival === 'cancelled' && (
          <p className="vb-note">No card added — {venue.name} isn't on the map yet.</p>
        )}
        <p className="vb-text">
          Add a card with Stripe to put {venue.name} on the map. <strong>Nothing is charged until {fmtDate(yearFromToday())}</strong>, then it's £20 a month. Cancel any time before then and you'll never pay.
        </p>
        <button className="vb-btn" onClick={activate} disabled={busy}>
          {busy ? 'Opening Stripe…' : 'Start free year →'}
        </button>
        <p className="vb-small">Secure checkout by Stripe. Stripe emails you a reminder before the first payment.</p>
        {error && <p className="vb-error">{error}</p>}
      </div>
    )
  }

  // ── Live ────────────────────────────────────────────────────────────────
  if (state === 'trialing' || state === 'active') {
    const stripeTrial = onStripeTrial(venue)
    let title, text
    if (state === 'active') {
      title = '✓ Subscription active'
      text = native ? 'Subscriptions, including cancellation, are managed from a web browser.' : null
    } else if (stripeTrial) {
      title = `Free until ${fmtDate(venue.trial_ends_at)}`
      text = native
        ? 'Subscriptions, including cancellation, are managed from a web browser.'
        : "After that it's £20 a month. Cancel any time before then and you won't pay anything."
    } else {
      const days = trialDaysLeft(venue)
      title = `Free trial — ${days} day${days === 1 ? '' : 's'} left`
      text = null
    }
    return (
      <div className={`vb-card ${state === 'active' ? 'vb-active' : 'vb-trial'}`}>
        {arrival === 'activated' && <p className="vb-note vb-note-good">🎉 You're live! {venue.name} is now on the map.</p>}
        <div className="vb-row">
          <p className="vb-title">{title}</p>
          {!native && venue.stripe_customer_id && (
            <button className="vb-btn vb-btn-quiet" onClick={manage} disabled={busy}>
              {busy ? 'Opening…' : 'Manage subscription'}
            </button>
          )}
        </div>
        {text && <p className="vb-text">{text}</p>}
        {error && <p className="vb-error">{error}</p>}
      </div>
    )
  }

  // ── Ended ───────────────────────────────────────────────────────────────
  return (
    <div className="vb-card vb-lapsed">
      <p className="vb-title">⚠ Off the map</p>
      {native ? (
        <>
          <p className="vb-text">This venue's subscription has ended. We can email you a link to restart it.</p>
          <button className="vb-btn vb-btn-quiet" onClick={sendEmail} disabled={busy}>
            {busy ? 'Sending…' : sentTo ? 'Send the email again' : 'Email me the link'}
          </button>
          {sentTo && <p className="vb-small">Sent to {sentTo}.</p>}
        </>
      ) : (
        <>
          <p className="vb-text">The subscription has ended, so customers can't see {venue.name} or its events. Restart it to put them back.</p>
          <button className="vb-btn" onClick={activate} disabled={busy}>
            {busy ? 'Opening Stripe…' : 'Reactivate — £20/month'}
          </button>
        </>
      )}
      {error && <p className="vb-error">{error}</p>}
    </div>
  )
}
