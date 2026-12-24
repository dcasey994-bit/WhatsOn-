import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { fetchVenueById, fetchPublicVenueEvents } from '../data/eventsStore.js'
import { resolveVenueType } from '../data/venueTypes.js'
import VenueSaveButton from '../components/VenueSaveButton.jsx'
import EventCard from '../components/EventCard.jsx'
import ErrorBanner from '../components/ErrorBanner.jsx'
import ReportHide from '../components/ReportHide.jsx'
import OpeningHours from '../components/OpeningHours.jsx'
import TagChips from '../components/TagChips.jsx'
import ImageViewer from '../components/ImageViewer.jsx'
import SpecialsList from '../components/SpecialsList.jsx'
import { useVenueSpecials } from '../data/specials.js'
import { track } from '../lib/analytics.js'
import { hasHours } from '../data/openingHours.js'
import './detail-shared.css'
import './VenueProfilePage.css'

export default function VenueProfilePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [venue, setVenue] = useState(null)
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState(false)   // the cover, full screen
  const specials = useVenueSpecials(id)
  const isPreview = pathname.startsWith('/manage/preview')
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(false)
    Promise.all([fetchVenueById(id), fetchPublicVenueEvents(id)])
      .then(([v, evs]) => {
        if (!active) return
        setVenue(v)
        setEvents(evs)
        if (v && !v.is_demo && !isPreview) track('venue_viewed', { venue_id: v.id, venue_type: v.type })
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setError(true)
        setLoading(false)
      })
    return () => { active = false }
  }, [id, attempt, isPreview])

  if (loading) {
    return (
      <div className="venue-profile detail-shell">
        <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
        <p className="vp-loading">Loading…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="venue-profile detail-shell">
        <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
        <ErrorBanner
          message="Couldn't load this venue. Check your connection."
          onRetry={() => setAttempt(a => a + 1)}
        />
      </div>
    )
  }

  if (!venue) {
    return (
      <div className="venue-profile detail-shell">
        <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
        <p className="vp-loading">Venue not found.</p>
      </div>
    )
  }

  return (
    <div className="venue-profile detail-shell">
      {/* Hero. A portrait cover is shown whole, with the name under it. */}
      {venue.cover_image_url && venue.cover_shape === 'portrait' ? (
      <div className="vp-hero detail-poster-hero detail-hero-base">
        <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
        <button
          type="button"
          className="detail-poster"
          style={{ backgroundImage: `url(${venue.cover_image_url})` }}
          onClick={() => setViewing(true)}
          aria-label="View the full image"
        />
        <div className="hero-content">
          <div className="vp-hero-row">
            {venue.type && <span className="hero-badge vp-type-badge">{resolveVenueType(venue.type)}</span>}
            <VenueSaveButton venueId={venue.id} />
          </div>
          <h1 className="hero-title">{venue.name}</h1>
        </div>
      </div>
      ) : (
      <div
        className={`vp-hero detail-hero-base ${venue.cover_image_url ? 'has-image on-image' : ''}`}
        style={venue.cover_image_url
          ? { backgroundImage: `linear-gradient(to top, rgba(15,15,20,0.98) 12%, rgba(15,15,20,0.55) 60%, rgba(15,15,20,0.35)), url(${venue.cover_image_url})` }
          : undefined}
      >
        {venue.cover_image_url && (
          <button type="button" className="hero-tap" onClick={() => setViewing(true)} aria-label="View the full image" />
        )}
        <button className="back-btn" onClick={() => navigate(-1)}>← Back</button>
        <div className="hero-content">
          <div className="vp-hero-row">
            {venue.type && <span className="hero-badge vp-type-badge">{resolveVenueType(venue.type)}</span>}
            <VenueSaveButton venueId={venue.id} />
          </div>
          <h1 className="hero-title">{venue.name}</h1>
        </div>
      </div>
      )}
      {viewing && venue.cover_image_url && (
        <ImageViewer src={venue.cover_image_url} alt={venue.name} onClose={() => setViewing(false)} />
      )}

      {/* Body */}
      <div className="detail-body-base">
        {venue.about && (
          <section className="detail-section">
            <h2>About</h2>
            <p className="vp-about">{venue.about}</p>
          </section>
        )}
        {venue.features?.length > 0 && (
          <section className="detail-section">
            <h2>Features</h2>
            <TagChips features={venue.features} featureView="venues" readOnly={pathname.startsWith('/manage/preview')} />
          </section>
        )}
        <section className="detail-section">
          <h2>Venue Info</h2>
          <div className="detail-row">
            <span className="detail-row-label">Address</span>
            <a
              className="detail-row-value"
              href={`https://maps.google.com/?q=${venue.lat},${venue.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {venue.address}
            </a>
          </div>
          {venue.phone && (
            <div className="detail-row">
              <span className="detail-row-label">Phone</span>
              <a className="detail-row-value" href={`tel:${venue.phone}`}>{venue.phone}</a>
            </div>
          )}
          {venue.website && (
            <div className="detail-row">
              <span className="detail-row-label">Website</span>
              <a
                className="detail-row-value"
                href={venue.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                {venue.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
              </a>
            </div>
          )}
          {venue.instagram && (
            <div className="detail-row">
              <span className="detail-row-label">Instagram</span>
              <a
                className="detail-row-value"
                href={`https://instagram.com/${venue.instagram}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                @{venue.instagram}
              </a>
            </div>
          )}
          {/* Capacity is deliberately not shown here. It is operational
              information for the venue's own team, not something customers
              browsing for a night out should see. It stays visible in venue
              management. */}
        </section>

        {(hasHours(venue.hours) || hasHours(venue.kitchen_hours) || venue.opening_hours) && (
          <section className="detail-section">
            <OpeningHours venue={venue} />
          </section>
        )}

        {specials.length > 0 && (
          <section className="detail-section">
            <h2>Food &amp; Drink Specials</h2>
            <SpecialsList specials={specials} />
          </section>
        )}

        <section className="vp-events-section">
          <h2 className="section-label">
            Events
            <span className="vp-events-count">
              {events.length} upcoming
            </span>
          </h2>
          {events.length === 0 ? (
            <p className="vp-empty">No upcoming events listed yet.</p>
          ) : (
            <div className="vp-events">
              {events.map(event => <EventCard key={event.id} event={event} showDate />)}
            </div>
          )}
        </section>

        {/* Not for the venue's own team, nor their preview of the page. */}
        {!venue.memberRole && !pathname.startsWith('/manage/preview') && (
          <ReportHide venueId={venue.id} venueName={venue.name} />
        )}
      </div>
    </div>
  )
}
