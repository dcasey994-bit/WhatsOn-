import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Header from '../components/Header.jsx'
import {
  myStaffRole, twoStepState, startTwoStepSetup, verifyTwoStep,
  fetchReviewQueue, reviewVenue, fetchAudit, fetchFeedback, fetchReports, resolveReport, fetchStaff, addStaff, removeStaff,
} from '../data/staffStore.js'
import { getUser } from '../data/authStore.js'
import './AdminPage.css'

// WhatsOn? staff area: check venues before they go on the map, see who did
// what, and (owners) manage staff. Website only — see App.jsx.
//
// Security lives in the database, not here: every action is refused unless
// the caller is on the staff list and has passed two-step sign-in. This page
// just walks them through that and shows the results.

const ROLE = { owner: 'Owner', manager: 'Manager', staff: 'Works there', promoter: 'Promoter / runs events', other: 'Other' }
const ACTION = { approve: 'approved', reject: 'rejected', add_staff: 'added staff', remove_staff: 'removed staff', resolve_report: 'closed a report about' }
const when = d => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function AdminPage() {
  const navigate = useNavigate()
  const [role, setRole] = useState(undefined)       // undefined = loading
  const [gate, setGate] = useState(null)            // two-step state
  const [tab, setTab] = useState('queue')

  const checkGate = useCallback(async () => setGate(await twoStepState()), [])

  useEffect(() => {
    myStaffRole().then(r => { setRole(r); if (r) checkGate() })
  }, [checkGate])

  if (role === undefined || (role && !gate)) {
    return <Shell><p className="ad-muted">Loading…</p></Shell>
  }
  if (!role) {
    return (
      <Shell>
        <p className="ad-muted">This area is for the WhatsOn? team.</p>
        <button className="ad-btn ad-btn-quiet" onClick={() => navigate('/')}>Back to WhatsOn?</button>
      </Shell>
    )
  }
  if (gate.state !== 'verified') {
    return <Shell><TwoStep gate={gate} onDone={checkGate} /></Shell>
  }

  return (
    <Shell>
      <div className="ad-tabs">
        <button className={tab === 'queue' ? 'active' : ''} onClick={() => setTab('queue')}>To review</button>
        <button className={tab === 'decided' ? 'active' : ''} onClick={() => setTab('decided')}>Decided</button>
        <button className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>Reports</button>
        <button className={tab === 'feedback' ? 'active' : ''} onClick={() => setTab('feedback')}>Feedback</button>
        <button className={tab === 'log' ? 'active' : ''} onClick={() => setTab('log')}>Activity</button>
        {role === 'owner' && <button className={tab === 'staff' ? 'active' : ''} onClick={() => setTab('staff')}>Staff</button>}
      </div>
      {tab === 'queue' && <Queue />}
      {tab === 'decided' && <Queue decided />}
      {tab === 'reports' && <ReportList />}
      {tab === 'feedback' && <FeedbackList />}
      {tab === 'log' && <Activity />}
      {tab === 'staff' && role === 'owner' && <StaffList />}
    </Shell>
  )
}

function Shell({ children }) {
  return (
    <div className="admin-page">
      <Header title="WhatsOn? staff" />
      <div className="ad-body">{children}</div>
    </div>
  )
}

// ── Two-step sign-in ────────────────────────────────────────────────────────
function TwoStep({ gate, onDone }) {
  const [setup, setSetup] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function begin() {
    setBusy(true); setError(null)
    try { setSetup(await startTwoStepSetup()) } catch (err) { setError(err.message) }
    setBusy(false)
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      await verifyTwoStep(setup?.factorId || gate.factorId, code)
      await onDone()
    } catch (err) { setError(err.message); setBusy(false) }
  }

  const needsSetup = gate.state === 'needs-setup'

  return (
    <div className="ad-card ad-twostep">
      <p className="ad-title">{needsSetup ? 'Set up two-step sign-in' : 'Enter your code'}</p>
      {needsSetup && !setup && (
        <>
          <p className="ad-text">
            Staff actions need a code from an authenticator app as well as your password, so a stolen password alone can't approve venues.
            You'll need an app such as <strong>Google Authenticator</strong> or <strong>Microsoft Authenticator</strong> on your phone.
          </p>
          <button className="ad-btn" onClick={begin} disabled={busy}>{busy ? 'Starting…' : 'Set it up'}</button>
        </>
      )}
      {needsSetup && setup && (
        <>
          <p className="ad-text">1. In your authenticator app, add an account and scan this code:</p>
          <img className="ad-qr" src={setup.qr} alt="QR code for your authenticator app" />
          <p className="ad-small">Can't scan? Choose "enter a setup key" in the app and type: <code>{setup.secret}</code></p>
          <p className="ad-text">2. Type the 6-digit code it shows:</p>
        </>
      )}
      {!needsSetup && <p className="ad-text">Open your authenticator app and type the 6-digit code for WhatsOn?.</p>}
      {(!needsSetup || setup) && (
        <form onSubmit={submit} className="ad-code-row">
          <input
            className="ad-input ad-code"
            inputMode="numeric" autoComplete="one-time-code" maxLength={7}
            value={code} onChange={e => setCode(e.target.value)} placeholder="123456" autoFocus
          />
          <button className="ad-btn" disabled={busy || code.replace(/\s/g, '').length !== 6}>{busy ? 'Checking…' : 'Continue'}</button>
        </form>
      )}
      {error && <p className="ad-error">{error}</p>}
    </div>
  )
}

// ── Review queue ────────────────────────────────────────────────────────────
function Queue({ decided = false }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(() => {
    setError(null)
    fetchReviewQueue({ includeDecided: decided })
      .then(r => setRows(decided ? r.filter(v => v.review_status !== 'pending') : r.filter(v => v.review_status === 'pending')))
      .catch(err => setError(err.message))
  }, [decided])
  useEffect(() => { load() }, [load])

  if (error) return <p className="ad-error">{error}</p>
  if (!rows) return <p className="ad-muted">Loading…</p>
  if (!rows.length) return <p className="ad-muted">{decided ? 'Nothing decided in the last 30 days.' : 'Nothing waiting. 🎉'}</p>
  return rows.map(v => <VenueToReview key={v.id} v={v} onDecided={load} decided={decided} />)
}

function VenueToReview({ v, onDecided, decided }) {
  const [checks, setChecks] = useState({})
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const tick = k => setChecks(c => ({ ...c, [k]: !c[k] }))

  async function decide(decision) {
    if (decision === 'approved' && !confirm(`Approve ${v.name}? It goes on the map straight away and they're emailed.`)) return
    setBusy(true); setError(null)
    try {
      await reviewVenue(v.id, decision, decision === 'rejected' ? note : null)
      onDecided()
    } catch (err) { setError(err.message); setBusy(false) }
  }

  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name} ${v.address}`)}`
  const site = v.website ? (/^https?:/i.test(v.website) ? v.website : `https://${v.website}`) : null

  return (
    <div className="ad-card">
      {v.cover_image_url && <div className="ad-cover" style={{ backgroundImage: `url(${v.cover_image_url})` }} />}
      <div className="ad-head">
        <p className="ad-title">{v.name}</p>
        <span className={`ad-status ad-status-${v.review_status}`}>{v.review_status === 'pending' ? 'Waiting' : v.review_status}</span>
      </div>
      <p className="ad-small">{v.type || 'Venue'} · submitted {when(v.created_at)} · {v.event_count} event{v.event_count === 1 ? '' : 's'} so far</p>

      <dl className="ad-facts">
        <dt>Address</dt><dd><a href={maps} target="_blank" rel="noopener noreferrer">{v.address} ↗</a></dd>
        <dt>Venue phone</dt><dd>{v.phone ? <a href={`tel:${v.phone}`}>{v.phone}</a> : '—'}</dd>
        <dt>Website</dt><dd>{site ? <a href={site} target="_blank" rel="noopener noreferrer">{v.website} ↗</a> : '—'}</dd>
        <dt>Instagram</dt><dd>{v.instagram ? <a href={`https://instagram.com/${v.instagram}`} target="_blank" rel="noopener noreferrer">@{v.instagram} ↗</a> : '—'}</dd>
        <dt>Submitted by</dt><dd>{v.submitter_name ? `${v.submitter_name} · ` : ''}<a href={`mailto:${v.submitter_email}`}>{v.submitter_email}</a></dd>
        <dt>Their role</dt><dd>{ROLE[v.submitter_role] || '—'}</dd>
        {v.about && (<><dt>About</dt><dd>{v.about}</dd></>)}
      </dl>

      {decided ? (
        <p className="ad-small">{v.review_status} {v.reviewed_at && when(v.reviewed_at)}{v.review_note ? ` — “${v.review_note}”` : ''}</p>
      ) : (
        <>
          <p className="ad-label">Checks</p>
          {[
            ['exists', 'The venue exists at this address (Google Maps)'],
            ['phone', "Called the venue's number and they confirmed this person"],
            ['web', 'Their email / website / Instagram match the venue'],
          ].map(([k, label]) => (
            <label key={k} className="ad-check">
              <input type="checkbox" checked={!!checks[k]} onChange={() => tick(k)} /> {label}
            </label>
          ))}

          {!rejecting ? (
            <div className="ad-actions">
              <button className="ad-btn" onClick={() => decide('approved')} disabled={busy}>{busy ? 'Saving…' : 'Approve'}</button>
              <button className="ad-btn ad-btn-danger" onClick={() => setRejecting(true)} disabled={busy}>Reject…</button>
            </div>
          ) : (
            <div className="ad-reject">
              <p className="ad-label">Reason (sent to them)</p>
              <textarea className="ad-input" rows={3} value={note} onChange={e => setNote(e.target.value)}
                placeholder="e.g. We couldn't reach the venue on that number — reply with a better time to call." />
              <div className="ad-actions">
                <button className="ad-btn ad-btn-quiet" onClick={() => setRejecting(false)} disabled={busy}>Cancel</button>
                <button className="ad-btn ad-btn-danger" onClick={() => decide('rejected')} disabled={busy || !note.trim()}>{busy ? 'Saving…' : 'Reject and email them'}</button>
              </div>
            </div>
          )}
        </>
      )}
      {error && <p className="ad-error">{error}</p>}
    </div>
  )
}

// ── Activity log ────────────────────────────────────────────────────────────
function Activity() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => { fetchAudit().then(setRows).catch(err => setError(err.message)) }, [])
  if (error) return <p className="ad-error">{error}</p>
  if (!rows) return <p className="ad-muted">Loading…</p>
  if (!rows.length) return <p className="ad-muted">Nothing yet.</p>
  return (
    <div className="ad-card">
      {rows.map((r, i) => (
        <div key={i} className="ad-log-row">
          <span className="ad-log-when">{when(r.at)}</span>
          <span><strong>{r.actor_email || 'someone'}</strong> {ACTION[r.action] || r.action} {r.venue_name || r.target}{r.note ? ` — “${r.note}”` : ''}</span>
        </div>
      ))}
    </div>
  )
}

// ── Feedback from users ─────────────────────────────────────────────────────
const FEEDBACK_KIND = { problem: 'Problem', idea: 'Idea', other: 'Other' }

function FeedbackList() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => { fetchFeedback().then(setRows).catch(err => setError(err.message)) }, [])
  if (error) return <p className="ad-error">{error}</p>
  if (!rows) return <p className="ad-muted">Loading…</p>
  if (!rows.length) return <p className="ad-muted">No feedback yet.</p>
  return rows.map(f => (
    <div key={f.id} className="ad-card">
      <div className="ad-head">
        <span className={`ad-status ad-fb-${f.kind}`}>{FEEDBACK_KIND[f.kind] || f.kind}</span>
        <span className="ad-small">{when(f.created_at)}</span>
      </div>
      <p className="ad-fb-message">{f.message}</p>
      <p className="ad-small">
        {f.email ? <a href={`mailto:${f.email}?subject=${encodeURIComponent('Re: your WhatsOn? feedback')}`}>{f.email}</a> : 'unknown'}
        {f.app_version && <> · {f.app_version}</>}
        {f.page && <> · on {f.page}</>}
      </p>
    </div>
  ))
}

// ── Reports from users ──────────────────────────────────────────────────────
// The Terms promise action within 24 hours. Remove the content (the venue's
// Edit screen, or reject the venue in "Decided"), then close the report.
const REPORT_REASON = {
  offensive: 'Offensive',
  misleading: 'Wrong / misleading',
  spam: 'Spam / not real',
  other: 'Other',
}

function ReportList() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  const load = useCallback(() => { fetchReports().then(setRows).catch(err => setError(err.message)) }, [])
  useEffect(() => { load() }, [load])

  async function close(r) {
    const note = prompt('Closing this report. What did you do? (e.g. "Removed the event", "Nothing wrong")')
    if (note === null) return
    setBusy(r.id)
    setError(null)
    try { await resolveReport(r.id, note); load() } catch (err) { setError(err.message) }
    setBusy(null)
  }

  if (error) return <p className="ad-error">{error}</p>
  if (!rows) return <p className="ad-muted">Loading…</p>
  if (!rows.length) return <p className="ad-muted">No reports yet.</p>
  return rows.map(r => (
    <div key={r.id} className="ad-card">
      <div className="ad-head">
        <span className={`ad-status ${r.resolved_at ? 'ad-fb-other' : 'ad-fb-problem'}`}>
          {r.resolved_at ? 'Closed' : 'Open'} · {REPORT_REASON[r.reason] || r.reason}
        </span>
        <span className="ad-small">{when(r.created_at)}</span>
      </div>
      <p className="ad-fb-message">
        {r.event_id
          ? <a href={`/event/${r.event_id}`} target="_blank" rel="noreferrer">{r.event_name || 'Event'}</a>
          : (r.event_name || (r.venue_id ? 'The venue itself' : 'Deleted'))}
        {r.venue_name && <> at {r.venue_id
          ? <a href={`/venue/${r.venue_id}`} target="_blank" rel="noreferrer">{r.venue_name}</a>
          : r.venue_name}</>}
      </p>
      {r.note && <p className="ad-fb-message">“{r.note}”</p>}
      <p className="ad-small">
        From {r.email ? <a href={`mailto:${r.email}?subject=${encodeURIComponent('Re: your WhatsOn? report')}`}>{r.email}</a> : 'unknown'}
        {r.resolved_at && <> · closed {when(r.resolved_at)}</>}
      </p>
      {!r.resolved_at && (
        <div className="ad-actions">
          <button className="ad-btn ad-btn-small" disabled={busy === r.id} onClick={() => close(r)}>
            {busy === r.id ? 'Closing…' : 'Close report'}
          </button>
        </div>
      )}
    </div>
  ))
}

// ── Staff (owner) ───────────────────────────────────────────────────────────
function StaffList() {
  const me = getUser()
  const [rows, setRows] = useState(null)
  const [email, setEmail] = useState('')
  const [newRole, setNewRole] = useState('reviewer')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(() => { fetchStaff().then(setRows).catch(err => setError(err.message)) }, [])
  useEffect(() => { load() }, [load])

  async function add(e) {
    e.preventDefault()
    setBusy(true); setError(null)
    try { await addStaff(email, newRole); setEmail(''); load() } catch (err) { setError(err.message) }
    setBusy(false)
  }

  async function remove(row) {
    if (!confirm(`Remove ${row.email} from WhatsOn? staff? They lose access straight away.`)) return
    setError(null)
    try { await removeStaff(row.user_id); load() } catch (err) { setError(err.message) }
  }

  return (
    <div className="ad-card">
      <p className="ad-title">Staff</p>
      <p className="ad-small">Reviewers can approve and reject venues. Owners can also add and remove staff. Everyone needs two-step sign-in to act.</p>
      {!rows ? <p className="ad-muted">Loading…</p> : rows.map(r => (
        <div key={r.user_id} className="ad-staff-row">
          <div>
            <p>{r.email}{r.user_id === me?.id ? ' (you)' : ''}</p>
            <p className="ad-small">{r.role === 'owner' ? 'Owner' : 'Reviewer'} · {r.has_two_step ? 'two-step on ✓' : 'two-step not set up yet'}</p>
          </div>
          {r.user_id !== me?.id && <button className="ad-btn ad-btn-quiet ad-btn-small" onClick={() => remove(r)}>Remove</button>}
        </div>
      ))}
      <form onSubmit={add} className="ad-add">
        <p className="ad-label">Add someone (they need a WhatsOn? account first)</p>
        <input className="ad-input" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="their@email.com" />
        <select className="ad-input" value={newRole} onChange={e => setNewRole(e.target.value)}>
          <option value="reviewer">Reviewer</option>
          <option value="owner">Owner</option>
        </select>
        <button className="ad-btn" disabled={busy}>{busy ? 'Adding…' : 'Add to staff'}</button>
      </form>
      {error && <p className="ad-error">{error}</p>}
    </div>
  )
}
