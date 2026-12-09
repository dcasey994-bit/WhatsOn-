import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ensureSignedIn } from '../data/authGate.js'
import { REPORT_REASONS, sendReport } from '../data/reportStore.js'
import { hideVenue, unhideVenue, useIsVenueHidden } from '../data/hiddenVenuesStore.js'
import './ReportHide.css'

// "Report" and "Hide this venue" at the foot of an event or venue page — what
// both stores require of apps with user-generated content (report it, block
// who posted it). Both need an account; signed out, they lead to sign-in.
//
// eventId set → reports that event; otherwise reports the venue.
export default function ReportHide({ eventId, venueId, venueName }) {
  const navigate = useNavigate()
  const hidden = useIsVenueHidden(venueId)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (!venueId) return null

  function openReport() {
    if (!ensureSignedIn(navigate)) return
    setSheet(true)
  }

  async function toggleHidden() {
    if (!ensureSignedIn(navigate)) return
    if (!hidden && !confirm(`Hide ${venueName || 'this venue'}? You won't see its events on your map or lists. You can undo this in Account settings.`)) return
    setBusy(true)
    setError(null)
    try {
      if (hidden) await unhideVenue(venueId)
      else await hideVenue(venueId)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return (
    <div className="rh">
      {hidden && (
        <p className="rh-hidden-note" role="status">
          You've hidden {venueName || 'this venue'}. Its events don't show on your map or lists.
        </p>
      )}
      <div className="rh-row">
        <button type="button" className="rh-link" onClick={openReport}>
          ⚑ Report {eventId ? 'this event' : 'this venue'}
        </button>
        <span className="rh-dot" aria-hidden="true">·</span>
        <button type="button" className="rh-link" onClick={toggleHidden} disabled={busy}>
          {hidden ? 'Show this venue again' : 'Hide this venue'}
        </button>
      </div>
      {error && <p className="rh-error" role="alert">{error}</p>}
      {sheet && (
        <ReportSheet
          eventId={eventId}
          venueId={venueId}
          venueName={venueName}
          hidden={hidden}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  )
}

function ReportSheet({ eventId, venueId, venueName, hidden, onClose }) {
  const [reason, setReason] = useState(null)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)
  const [hiddenNow, setHiddenNow] = useState(false)

  // Stop the page behind scrolling while the sheet is up.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  async function submit(e) {
    e.preventDefault()
    if (!reason || sending) return
    setSending(true)
    setError(null)
    try {
      await sendReport({ eventId: eventId || null, venueId: eventId ? null : venueId, reason, note: note.trim() })
      setSent(true)
    } catch (err) {
      setError(err.message)
    }
    setSending(false)
  }

  async function hideToo() {
    try {
      await hideVenue(venueId)
      setHiddenNow(true)
    } catch (err) {
      setError(err.message)
    }
  }

  return createPortal(
    <div className="rh-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="rh-sheet" role="dialog" aria-modal="true" aria-labelledby="rh-title">
        {sent ? (
          <div role="status">
            <div className="rh-tick" aria-hidden="true">✓</div>
            <h2 id="rh-title" className="rh-title">Thanks for telling us</h2>
            <p className="rh-text">
              The WhatsOn? team will look at it within 24 hours and remove anything that breaks our rules.
            </p>
            {!hidden && !hiddenNow && (
              <button type="button" className="rh-btn rh-btn-quiet" onClick={hideToo}>
                Also hide {venueName || 'this venue'}
              </button>
            )}
            {hiddenNow && <p className="rh-text">Hidden. You won't see its events any more.</p>}
            {error && <p className="rh-error" role="alert">{error}</p>}
            <button type="button" className="rh-btn" onClick={onClose}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h2 id="rh-title" className="rh-title">Report {eventId ? 'this event' : 'this venue'}</h2>
            <p className="rh-text">What's wrong with it?</p>
            <div className="rh-reasons" role="radiogroup" aria-label="Reason">
              {REPORT_REASONS.map(r => (
                <button
                  key={r.key}
                  type="button"
                  role="radio"
                  aria-checked={reason === r.key}
                  className={`rh-reason ${reason === r.key ? 'active' : ''}`}
                  onClick={() => setReason(r.key)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <textarea
              className="rh-note"
              value={note}
              onChange={e => setNote(e.target.value.slice(0, 1000))}
              placeholder="Anything else we should know? (optional)"
              rows={3}
            />
            {error && <p className="rh-error" role="alert">{error}</p>}
            <div className="rh-actions">
              <button type="button" className="rh-btn rh-btn-quiet" onClick={onClose}>Cancel</button>
              <button type="submit" className="rh-btn" disabled={!reason || sending}>
                {sending ? 'Sending…' : 'Send report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
