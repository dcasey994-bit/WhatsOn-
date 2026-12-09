import { hasHours, statusNow, statusText, summarise } from '../data/openingHours.js'
import './OpeningHours.css'

// Opening times and kitchen times on a venue's page: where things stand now,
// then the week in short ("Mon – Thu 12:00 – 23:00"). Falls back to the old
// free-text opening_hours for venues that have not set the new times.
export default function OpeningHours({ venue, compact = false }) {
  const open = hasHours(venue.hours)
  const kitchen = hasHours(venue.kitchen_hours)
  if (!open && !kitchen && !venue.opening_hours) return null

  return (
    <div className={`oh ${compact ? 'oh-compact' : ''}`}>
      {open ? (
        <Week title="Opening times" week={venue.hours} />
      ) : venue.opening_hours ? (
        <div className="oh-block">
          <span className="oh-title">Opening times</span>
          <p className="oh-text">{venue.opening_hours}</p>
        </div>
      ) : null}
      {kitchen && <Week title="Kitchen" week={venue.kitchen_hours} kitchen />}
    </div>
  )
}

function Week({ title, week, kitchen = false }) {
  const status = statusNow(week)
  return (
    <div className="oh-block">
      <span className="oh-title">{title}</span>
      {status && (
        <p className={`oh-status ${status.open ? 'is-open' : ''}`}>
          {statusText(status, { kitchen })}
        </p>
      )}
      <dl className="oh-week">
        {summarise(week).map(r => (
          <div key={r.label} className="oh-row">
            <dt>{r.label}</dt>
            <dd className={r.text === 'Closed' ? 'is-closed' : ''}>{r.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
