import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { venuePath, NEW_VENUE_PATH } from '../data/appMode.js'
import { fetchMyVenues, getSubscriptionState, getReviewState, trialLabel, PAYMENTS_ENABLED } from '../data/eventsStore.js'
import { resolveVenueType } from '../data/venueTypes.js'
import Header from '../components/Header.jsx'
import ErrorBanner from '../components/ErrorBanner.jsx'
import { getUser } from '../data/authStore.js'
import { loadDraft } from '../lib/drafts.js'
import './VenueListPage.css'

function subBadge(venue) {
  const review = getReviewState(venue)
  if (review === 'pending') return { label: 'Being checked', cls: 'vl-badge-trial' }
  if (review === 'rejected') return { label: 'Not approved', cls: 'vl-badge-lapsed' }
  const s = getSubscriptionState(venue)
  if (!PAYMENTS_ENABLED && s !== 'archived') return { label: 'Live', cls: 'vl-badge-active' }
  if (s === 'active') return { label: 'Active', cls: 'vl-badge-active' }
  if (s === 'pending') return { label: 'Not live yet', cls: 'vl-badge-trial' }
  if (s === 'trialing') return { label: `Free · ${trialLabel(venue)}`, cls: 'vl-badge-trial' }
  return { label: 'Archived', cls: 'vl-badge-lapsed' }
}

function roleBadge(venue) {
  if (venue.memberRole === 'admin') return { label: 'Admin', cls: 'vl-badge-role-admin' }
  return { label: 'Events Manager', cls: 'vl-badge-role-manager' }
}

export default function VenueListPage() {
  const [venues, setVenues] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const navigate = useNavigate()
  // A venue they started registering and have not sent yet (lib/drafts.js).
  const [draft] = useState(() => loadDraft(`venue.${getUser()?.id ?? 'anon'}`))
  const draftCard = draft && (
    <button className="vl-card vl-card-draft" onClick={() => navigate(NEW_VENUE_PATH)}>
      <div className="vl-card-main">
        <p className="vl-card-name">{draft.venueForm?.name?.trim() || 'Your new venue'}</p>
        <p className="vl-card-addr">Not sent yet — tap to carry on</p>
      </div>
      <div className="vl-card-side">
        <span className="vl-badge vl-badge-trial">Draft</span>
        <span className="vl-chevron">›</span>
      </div>
    </button>
  )

  function load() {
    setLoading(true)
    setError(false)
    fetchMyVenues()
      .then(vs => { setVenues(vs); setLoading(false) })
      .catch(() => { setError(true); setLoading(false) })
  }

  useEffect(() => { load() }, [])

  return (
    <div className="venue-list-page">
      <Header title="My Venues" />

      {/* Outside the scrolling area, so it stays put however far down the
          list you are. Adding a venue is the reason to be on this page. */}
      {!loading && !error && venues.length > 0 && (
        <div className="vl-add-bar">
          <button className="vl-add-btn" onClick={() => navigate(NEW_VENUE_PATH)}>
            {draft ? '+ Carry on with your new venue' : '+ Add another venue'}
          </button>
        </div>
      )}

      <div className="vl-body">
        {loading ? (
          <p className="vl-loading">Loading…</p>
        ) : error ? (
          <ErrorBanner message="Couldn't load your venues. Check your connection." onRetry={load} />
        ) : venues.length === 0 ? (
          draftCard || (
            <div className="vl-empty">
              <p>You haven&apos;t added a venue yet.</p>
              <button className="vl-add-btn" onClick={() => navigate(NEW_VENUE_PATH)}>
                + Add your first venue
              </button>
            </div>
          )
        ) : (
          <>
            {draftCard}
            {venues.map(venue => {
              const sub = subBadge(venue)
              const role = roleBadge(venue)
              return (
                <button
                  key={venue.id}
                  className="vl-card"
                  onClick={() => navigate(venuePath(venue.id))}
                >
                  <div className="vl-card-main">
                    <p className="vl-card-name">{venue.name}</p>
                    <p className="vl-card-type">{resolveVenueType(venue.type) || 'Venue'}</p>
                    <p className="vl-card-addr">{venue.address}</p>
                  </div>
                  <div className="vl-card-side">
                    <span className={`vl-badge ${role.cls}`}>{role.label}</span>
                    {venue.memberRole === 'admin' && (
                      <span className={`vl-badge ${sub.cls}`}>{sub.label}</span>
                    )}
                    <span className="vl-chevron">›</span>
                  </div>
                </button>
              )
            })}
          </>
        )}
      </div>
    </div>
  )
}
