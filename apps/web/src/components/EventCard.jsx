import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { publicPath } from '../data/appMode.js'
import { getCategory } from '../data/events.js'
import { formatTimeRange } from '../data/eventTime.js'
import { isSaved, toggleSaved, subscribe } from '../data/savedStore.js'
import { ensureSignedIn } from '../data/authGate.js'
import './EventCard.css'

// showDate: for lists that are not already grouped under day headings, such as
// a venue's page, where a weekly quiz would otherwise read as one event listed
// several times.
export default function EventCard({ event, showDate = false }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const cat = getCategory(event.category)
  const [saved, setSaved] = useState(() => isSaved(event.id))

  useEffect(() => subscribe(() => setSaved(isSaved(event.id))), [event.id])

  function handleSave(e) {
    e.stopPropagation()
    if (!ensureSignedIn(navigate)) return
    toggleSaved(event.id)
  }

  return (
    <div className="event-card" onClick={() => navigate(publicPath(pathname, `/event/${event.id}`))}>
      {event.image && (
        // A poster's title is usually near its top, so show that part of it.
        <div className={`card-image ${event.imageShape === 'portrait' ? 'is-portrait' : ''}`} style={{ backgroundImage: `url(${event.image})` }} />
      )}

      <div className="card-header">
        <span className="cat-badge" style={{ background: cat.bg, color: cat.color }}>
          {cat.label}
        </span>
        <button
          className={`heart-btn ${saved ? 'saved' : ''}`}
          onClick={handleSave}
          aria-label={saved ? 'Unsave event' : 'Save event'}
        >
          {saved ? '♥' : '♡'}
        </button>
      </div>

      <h3 className="card-title">{event.name}</h3>
      <p className="card-venue">{event.venue}</p>

      {event.specialOffer && (
        <p className="card-offer">🎉 {event.specialOffer}</p>
      )}

      <div className="card-meta">
        <span className="meta-item">🕐 {showDate && event.date ? `${event.date} · ` : ''}{formatTimeRange(event.time, event.endTime)}</span>
        {event.distance && <span className="meta-item">📍 {event.distance}</span>}
        <span
          className="meta-price"
          style={{ color: event.price === 0 ? 'var(--cat-music)' : 'var(--text)' }}
        >
          {event.price === 0 ? 'Free' : `£${event.price}`}
        </span>
      </div>

      {event.ticketsLeft !== null && event.ticketsLeft < 30 && (
        <p className="low-tickets">⚡ Only {event.ticketsLeft} tickets left</p>
      )}
    </div>
  )
}
