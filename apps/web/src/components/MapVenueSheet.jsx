import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCategory } from '../data/events.js'
import { resolveVenueType, getVenueTypeColor } from '../data/venueTypes.js'
import { distanceKm, formatDistance } from '../data/location.js'
import { statusNow, statusText } from '../data/openingHours.js'
import { areaFromAddress } from '../lib/area.js'
import VenueSaveButton from './VenueSaveButton.jsx'
import MapCardHero, { MapCardPoster } from './MapCardHero.jsx'
import ImageViewer from './ImageViewer.jsx'
import { VENUE_ICON } from '../data/mapIcons.js'
import { featureInfo } from '../data/tags.js'
import { useVenueSpecials, onNowFor, kindInfo } from '../data/specials.js'
import './map-sheet.css'
import './map-card.css'

const SHOWN = 3

// A venue tapped on the Venues map: its photo, whether it's open, and the
// next few events.
export default function MapVenueSheet({ venue, events = [], coords, onClose }) {
  const navigate = useNavigate()
  const specials = useVenueSpecials(venue?.id)
  const [viewing, setViewing] = useState(false)
  if (!venue) return null
  const special = onNowFor(specials)

  const type = resolveVenueType(venue.type) || 'Other'
  const area = areaFromAddress(venue.address)
  const distance = coords ? formatDistance(distanceKm(coords.lat, coords.lng, venue.lat, venue.lng)) : null
  const street = (venue.address || '').split(',')[0]
  const place = [area || street, distance && `${distance} away`].filter(Boolean).join(' · ')
  const open = statusNow(venue.hours)
  const kitchen = statusNow(venue.kitchen_hours)
  const features = (venue.features || []).map(featureInfo).filter(Boolean).slice(0, 3)
  const portrait = Boolean(venue.cover_image_url) && venue.cover_shape === 'portrait'
  const upcoming = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt))

  return (
    <div className="map-sheet mc" role="dialog" aria-label={venue.name}>
      <MapCardHero
        image={venue.cover_image_url}
        portrait={portrait}
        onImageClick={() => setViewing(true)}
        color={getVenueTypeColor(type)}
        icon={VENUE_ICON[type] || '📍'}
        badge={type}
        badgeColor="#0f0f14"
        onClose={onClose}
      />
      <div className="mc-body">
        {portrait ? (
          <MapCardPoster image={venue.cover_image_url} onClick={() => setViewing(true)}>
            <h3 className="mc-title">{venue.name}</h3>
            {place && <p className="mc-area">{place}</p>}
          </MapCardPoster>
        ) : (
          <>
            <h3 className="mc-title">{venue.name}</h3>
            {place && <p className="mc-area">{place}</p>}
          </>
        )}

        {(open || kitchen || special || features.length > 0) && (
          <div className="mc-tags">
            {special && (
              <span className="mc-tag is-offer">
                {kindInfo(special.special.kind).icon} {special.special.name} on now · until {special.until}
              </span>
            )}
            {open && <span className={`mc-tag ${open.open ? 'is-open' : ''}`}>{statusText(open)}</span>}
            {kitchen && <span className={`mc-tag ${kitchen.open ? 'is-open' : ''}`}>🍽 {statusText(kitchen, { kitchen: true })}</span>}
            {features.map(f => <span key={f.key} className="mc-tag">{f.icon} {f.label}</span>)}
          </div>
        )}

        {upcoming.length === 0 ? (
          <p className="mc-empty">No upcoming events listed yet.</p>
        ) : (
          <ul className="mc-list">
            {upcoming.slice(0, SHOWN).map(event => {
              const cat = getCategory(event.category)
              const d = new Date(`${event.dateKey}T00:00:00`)
              return (
                <li key={event.id}>
                  <button className="mc-row" onClick={() => navigate(`/event/${event.id}`)}>
                    <span className="mc-date">
                      <small>{d.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}</small>
                      {d.getDate()}
                    </span>
                    <span className="mc-dot" style={{ background: cat.color }} />
                    <span className="mc-row-main">
                      <span className="mc-row-name">{event.name}</span>
                      <span className="mc-row-meta">{event.time} · {event.price === 0 ? 'Free' : `£${event.price}`}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {upcoming.length > SHOWN && (
          <p className="mc-more">+{upcoming.length - SHOWN} more coming up</p>
        )}

        <div className="mc-actions">
          <button className="mc-primary" onClick={() => navigate(`/venue/${venue.id}`)}>View venue</button>
          <VenueSaveButton venueId={venue.id} className="mc-square" />
        </div>
      </div>
      {viewing && venue.cover_image_url && (
        <ImageViewer src={venue.cover_image_url} alt={venue.name} onClose={() => setViewing(false)} />
      )}
    </div>
  )
}
