import { useState } from 'react'
import { getReviewState, resubmitVenue, fetchVenueById } from '../data/eventsStore.js'
import './VenueBillingCard.css'

// Where a venue is in WhatsOn?'s check before going on the map, for its team.
// Nothing is shown once it is approved: being live is the normal state.
export default function VenueReviewCard({ venue, onVenueChange }) {
  const state = getReviewState(venue)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (state === 'approved') return null

  async function resubmit() {
    setBusy(true)
    setError(null)
    try {
      await resubmitVenue(venue)
      const fresh = await fetchVenueById(venue.id)
      if (fresh) onVenueChange(fresh)
    } catch (err) {
      setError(err.message || 'Could not resubmit. Please try again.')
    }
    setBusy(false)
  }

  if (state === 'rejected') {
    return (
      <div className="vb-card vb-lapsed">
        <p className="vb-title">We couldn't approve {venue.name} yet</p>
        {venue.review_note && <p className="vb-reason">{venue.review_note}</p>}
        <p className="vb-text">
          Update the details below (Edit), then send it back to us. Questions? Email hello@whatsonapp.uk.
        </p>
        <button className="vb-btn" onClick={resubmit} disabled={busy}>
          {busy ? 'Sending…' : 'Resubmit for review'}
        </button>
        {error && <p className="vb-error">{error}</p>}
      </div>
    )
  }

  return (
    <div className="vb-card vb-pending">
      <p className="vb-title">We're checking {venue.name}</p>
      <p className="vb-text">
        Every venue is checked by the WhatsOn? team before it goes on the map — usually within a day. We may give you a quick call on the venue's number.
      </p>
      <p className="vb-text">
        <strong>Start adding events now:</strong> they'll appear as soon as you're approved, and we'll email you when that happens.
      </p>
    </div>
  )
}
