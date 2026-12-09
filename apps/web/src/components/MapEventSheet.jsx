import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCategory, CATEGORIES } from '../data/events.js'
import { isSaved, toggleSaved, subscribe } from '../data/savedStore.js'
import { ensureSignedIn } from '../data/authGate.js'
import { formatTimeRange } from '../data/eventTime.js'
import { distanceKm, formatDistance } from '../data/location.js'
import { DAYS } from '../data/openingHours.js'
import { areaFromAddress } from '../lib/area.js'
import { shareLink } from '../lib/share.js'
import MapCardHero, { MapCardPoster } from './MapCardHero.jsx'
import ImageViewer from './ImageViewer.jsx'
import { CATEGORY_ICON } from '../data/mapIcons.js'
import { tagInfo, featureInfo } from '../data/tags.js'
import { useVenueSpecials, duringFor, kindInfo } from '../data/specials.js'
import './map-sheet.css'
import './map-card.css'

// "FRI 11 DEC" from the event's ISO date, or TONIGHT / TOMORROW.
function whenLabel(event) {
  if (event.date === 'Tonight' || event.date === 'Tomorrow') return event.date.toUpperCase()
  const d = new Date(`${event.dateKey}T00:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '').toUpperCase()
}

// The venue's kitchen times on the day of the event, if it has set them.
function foodOnTheDay(event) {
  if (!event.kitchenHours || !event.dateKey) return null
  const day = DAYS[(new Date(`${event.dateKey}T00:00:00`).getDay() + 6) % 7]
  const k = event.kitchenHours[day]
  return k ? `Food ${k.open} – ${k.close}` : null
}

export default function MapEventSheet({ event, coords, onClose }) {
  const navigate = useNavigate()
  const [saved, setSaved] = useState(() => event ? isSaved(event.id) : false)
  const [copied, setCopied] = useState(false)
  const [viewing, setViewing] = useState(false)
  const specials = useVenueSpecials(event?.venueId)

  useEffect(() => {
    if (!event) return
    setSaved(isSaved(event.id))
    return subscribe(() => setSaved(isSaved(event.id)))
  }, [event])

  if (!event) return null

  const cat = getCategory(event.category)
  // Retired keys (karaoke, jazz…) resolve to their current category's icon.
  const catKey = Object.keys(CATEGORIES).find(k => CATEGORIES[k] === cat)
  const icon = CATEGORY_ICON[catKey] || '🎉'
  const area = areaFromAddress(event.address)
  const distance = coords ? formatDistance(distanceKm(coords.lat, coords.lng, event.lat, event.lng)) : null
  const place = [area, distance && `${distance} away`].filter(Boolean).join(' · ')
  const food = foodOnTheDay(event)
  const special = duringFor(specials, event.dateKey, event.time)

  function handleSave() {
    if (!ensureSignedIn(navigate)) return
    toggleSaved(event.id)
  }

  async function handleShare() {
    const outcome = await shareLink({
      title: event.name,
      text: `${event.name} at ${event.venue} — ${event.date}, ${event.time}`,
      url: `https://whatsonapp.uk/event/${event.id}`,
    }).catch(() => null)
    if (outcome === 'copied') {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // The event's own image, else the venue's cover — and that image's shape.
  const img = event.image || event.venueCover
  const portrait = Boolean(img) && (event.image ? event.imageShape : event.venueCoverShape) === 'portrait'

  const head = (
    <>
      <h3 className="mc-title">{event.name}</h3>

      {event.fromDB && event.venueId ? (
        <button className="mc-venue" onClick={() => navigate(`/venue/${event.venueId}`)}>
          📍 <span className="mc-venue-name">{event.venue}</span> <span className="mc-chev">›</span>
        </button>
      ) : (
        <p className="mc-venue">📍 {event.venue}</p>
      )}
      {place && <p className="mc-area">{place}</p>}

      <p className="mc-when">
        <span>{whenLabel(event)}</span>
        <span className="mc-sep">·</span>
        <span>{formatTimeRange(event.time, event.endTime)}</span>
        <span className="mc-sep">·</span>
        <span className={event.price === 0 ? 'mc-free' : ''}>
          {event.price === 0 ? 'Free' : `£${event.price}`}
        </span>
      </p>
    </>
  )

  return (
    <div className="map-sheet mc" role="dialog" aria-label={event.name}>
      <MapCardHero
        image={img}
        portrait={portrait}
        onImageClick={() => setViewing(true)}
        color={cat.color}
        icon={icon}
        badge={cat.label}
        onClose={onClose}
      />
      <div className="mc-body">
        {portrait ? (
          <MapCardPoster image={img} onClick={() => setViewing(true)}>
            {head}
          </MapCardPoster>
        ) : head}

        <div className="mc-tags">
          {event.specialOffer && <span className="mc-tag is-offer">🎉 {event.specialOffer}</span>}
          {special && <span className="mc-tag is-offer">{kindInfo(special.kind).icon} {special.name} during this event</span>}
          <span className="mc-tag">{event.ticket_url ? '🎟 Tickets' : 'Walk-in'}</span>
          {food && <span className="mc-tag">🍽 {food}</span>}
          {/* What kind of event first, then the venue's — a few, not all. */}
          {[...(event.tags || []).map(tagInfo), ...(event.features || []).map(featureInfo)]
            .filter(Boolean).slice(0, 3)
            .map(t => <span key={t.key} className="mc-tag">{t.icon} {t.label}</span>)}
        </div>

        <div className="mc-actions">
          <button className="mc-primary" onClick={() => navigate(`/event/${event.id}`)}>View event</button>
          <button
            className={`mc-square ${saved ? 'saved' : ''}`}
            onClick={handleSave}
            aria-label={saved ? 'Unsave' : 'Save event'}
          >
            {saved ? '♥' : '♡'}
          </button>
          <button className="mc-square" onClick={handleShare} aria-label="Share event">
            {copied ? '✓' : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 16V3" />
                <path d="M8 7l4-4 4 4" />
                <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
              </svg>
            )}
          </button>
        </div>
      </div>
      {viewing && img && <ImageViewer src={img} alt={event.name} onClose={() => setViewing(false)} />}
    </div>
  )
}
