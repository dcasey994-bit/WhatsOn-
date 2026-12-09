import { useNavigate } from 'react-router-dom'
import { getCategory } from '../data/events.js'
import { formatTimeRange } from '../data/eventTime.js'
import { areaFromAddress } from '../lib/area.js'
import MapCardHero from './MapCardHero.jsx'
import './map-sheet.css'
import './map-card.css'

// Shown when a map pin covers more than one event at the same venue. Tapping
// straight through to a single event would be a guess about which one the
// person meant, so list them and let them pick.
export default function MapVenueEventsSheet({ group, onClose }) {
  const navigate = useNavigate()
  if (!group) return null

  const { venue, venueId, events } = group
  const first = events[0] || {}
  const area = areaFromAddress(first.address)

  return (
    <div className="map-sheet mc" role="dialog" aria-label={venue}>
      <MapCardHero
        // A wide picture only: a poster would cover the map, and this card
        // is a list to pick from.
        image={(first.venueCoverShape !== 'portrait' && first.venueCover)
          || events.find(e => e.image && e.imageShape !== 'portrait')?.image}
        color="#009955"
        icon="📍"
        badge={`${events.length} events`}
        onClose={onClose}
      />
      <div className="mc-body">
        <h3 className="mc-title">{venue}</h3>
        {area && <p className="mc-area">{area}</p>}
        <ul className="mc-list">
          {events.map(event => {
            const cat = getCategory(event.category)
            return (
              <li key={event.id}>
                <button className="mc-row" onClick={() => navigate(`/event/${event.id}`)}>
                  <span className="mc-dot" style={{ background: cat.color }} />
                  <span className="mc-row-main">
                    <span className="mc-row-name">{event.name}</span>
                    <span className="mc-row-meta">
                      {cat.label} · {formatTimeRange(event.time, event.endTime)} · {event.price === 0 ? 'Free' : `£${event.price}`}
                    </span>
                  </span>
                  <span className="mc-chev">›</span>
                </button>
              </li>
            )
          })}
        </ul>
        {venueId && (
          <div className="mc-actions">
            <button className="mc-primary" onClick={() => navigate(`/venue/${venueId}`)}>View venue</button>
          </div>
        )}
      </div>
    </div>
  )
}
