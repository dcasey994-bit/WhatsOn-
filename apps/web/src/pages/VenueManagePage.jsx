import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { VENUE_HOME } from '../data/appMode.js'
import { CATEGORIES, getCategory } from '../data/events.js'
import {
  fetchVenueById, fetchVenueEvents, fetchPastVenueEvents,
  createEvent, updateEvent, deleteEvent,
  fetchVenueMembers, addVenueMember, removeVenueMember, updateMemberRole,
  updateVenue, normalizeWebsite, normalizeInstagram, deleteVenue, PAYMENTS_ENABLED, hasLiveStripeSubscription,
  createEventSeries, updateEventSeriesFrom, deleteEventSeriesFrom, fetchVenueEventStats,
} from '../data/eventsStore.js'
import { REPEAT_OPTIONS, describeRepeat, repeatDates, defaultUntil, maxUntil } from '../data/recurrence.js'
import { VENUE_TYPES, venueTypeOptions, resolveVenueType } from '../data/venueTypes.js'
import { endsNextDay, formatTimeRange } from '../data/eventTime.js'
import { getUser } from '../data/authStore.js'
import { useReloadEvents } from '../data/EventsContext.jsx'
import Header from '../components/Header.jsx'
import AddressPicker from '../components/AddressPicker.jsx'
import VenueAttention from '../components/VenueAttention.jsx'
import VenueBillingCard from '../components/VenueBillingCard.jsx'
import VenueReviewCard from '../components/VenueReviewCard.jsx'
import VenueChecklist from '../components/VenueChecklist.jsx'
import PhotoField from '../components/PhotoField.jsx'
import { loadDraft, saveDraft, clearDraft, hasContent } from '../lib/drafts.js'
import './VenuePage.css'
import './VenueManagePage.css'
import HoursEditor from '../components/HoursEditor.jsx'
import OpeningHours from '../components/OpeningHours.jsx'
import { cleanWeek, hasHours } from '../data/openingHours.js'
import TagPicker from '../components/TagPicker.jsx'
import SpecialsManager from '../components/SpecialsManager.jsx'
import { VENUE_FEATURES, FEATURE_GROUPS, MAX_EVENT_TAGS, tagsForCategory, cleanTags, cleanFeatures } from '../data/tags.js'

const BLANK_EVENT = {
  name: '', category: 'music', date: '', time: '', end_time: '',
  price: '', capacity: '', ticket_url: '', description: '', image_url: '',
  special_offer: '',
  tags: [],
  features: null,   // null = same as the venue
  image_shape: 'landscape',
}

export default function VenueManagePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // Read once at mount. The effect below clears this from history, and it must
  // not re-run (and refetch the venue) when it does — a ref is not reactive.
  const requestedEditRef = useRef(location.state?.editEventId ?? null)
  // How they arrived, read once: back from Stripe (?activated=1 /
  // ?activation=cancelled) or from the setup email (?activate=1). Cleared from
  // the address bar below so a refresh does not replay it.
  const arrivalRef = useRef((() => {
    const q = new URLSearchParams(location.search)
    if (q.get('activated')) return 'activated'
    if (q.get('activation') === 'cancelled') return 'cancelled'
    if (q.get('activate')) return 'from-email'
    return null
  })())
  const [venue, setVenue] = useState(null)
  const [upcomingEvents, setUpcomingEvents] = useState([])
  const [pastEvents, setPastEvents] = useState([])
  const [eventTab, setEventTab] = useState('upcoming')
  const [view, setView] = useState('main')  // 'main' | 'add' | 'edit-venue'
  const [loading, setLoading] = useState(true)
  const [notMine, setNotMine] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [form, setForm] = useState(BLANK_EVENT)
  const [editingId, setEditingId] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [members, setMembers] = useState([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('events_manager')
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState(null)
  const [venueForm, setVenueForm] = useState(null)
  const [geocoded, setGeocoded] = useState(null)
  const [savingVenue, setSavingVenue] = useState(false)
  const [venueError, setVenueError] = useState(null)
  // Repeating events (new events only) and editing a run of them.
  const [repeat, setRepeat] = useState('none')
  const [repeatUntil, setRepeatUntil] = useState('')
  const [editingEvent, setEditingEvent] = useState(null)
  const [applyToSeries, setApplyToSeries] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [stats, setStats] = useState({})
  const [uploadingCover, setUploadingCover] = useState(false)
  const [draftRestored, setDraftRestored] = useState(false)
  const teamRef = useRef(null)
  const reloadEvents = useReloadEvents()

  // The billing card re-reads the venue after Stripe; fold that in.
  const mergeVenue = useCallback(fresh => setVenue(v => ({ ...v, ...fresh })), [])

  // A new event being written is kept on this device as they type
  // (lib/drafts.js), one per venue, so going back or leaving the app does not
  // lose it. Edits to existing events are not drafted.
  const eventDraftKey = venue ? `event.${venue.id}.${getUser()?.id ?? 'anon'}` : null
  // Only ever saved here; cleared when the event is posted or they tap Start
  // again. (Clearing on a blank form would also wipe it the moment an edit to
  // another event is saved, which resets the form.)
  const draftingNew = view === 'add' && !editingId
  useEffect(() => {
    if (!eventDraftKey || !draftingNew || saving) return
    const typed = hasContent({ ...form, category: '' }, { ...BLANK_EVENT, category: '' }) || repeat !== 'none'
    if (typed) saveDraft(eventDraftKey, { form, repeat, repeatUntil })
  }, [eventDraftKey, draftingNew, saving, form, repeat, repeatUntil])

  // Drop ?activated / ?activate from the address once read (arrivalRef).
  useEffect(() => {
    if (arrivalRef.current) navigate(location.pathname, { replace: true, state: location.state })
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  async function loadEvents(venueId) {
    const [upcoming, past] = await Promise.all([
      fetchVenueEvents(venueId),
      fetchPastVenueEvents(venueId),
    ])
    setUpcomingEvents(upcoming)
    setPastEvents(past)
    return [...upcoming, ...past]
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchVenueById(id).then(async v => {
      if (!active) return
      if (!v || !v.memberRole) {
        setNotMine(true)
        setLoading(false)
        return
      }
      setVenue(v)
      const loads = [loadEvents(v.id), fetchVenueEventStats(v.id).then(setStats).catch(() => {})]
      if (v.memberRole === 'admin') {
        loads.push(fetchVenueMembers(v.id).then(setMembers).catch(() => {}))
      }
      const [allEvents] = await Promise.all(loads)
      if (!active) return
      setLoading(false)

      // Arrived from the Upcoming/Past lists, which span every venue and have
      // no editor of their own. Open the event they picked.
      const wanted = requestedEditRef.current
      if (wanted) {
        requestedEditRef.current = null
        const ev = allEvents.find(e => String(e.id) === String(wanted))
        if (ev) handleEdit(ev)
        // Consume it, so going back or refreshing does not reopen the editor.
        navigate(location.pathname, { replace: true, state: null })
      }
    })
    return () => { active = false }
    // navigate and location.pathname are stable for a given route; including
    // them would refetch the venue when the editor state is cleared below.
  }, [id])  // eslint-disable-line react-hooks/exhaustive-deps

  const events = eventTab === 'upcoming' ? upcomingEvents : pastEvents

  async function handleAddEvent(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const fields = {
      name: form.name,
      category: form.category,
      date: form.date,
      time: form.time,
      end_time: form.end_time || null,
      price: form.price === '' ? 0 : Number(form.price),
      capacity: form.capacity ? Number(form.capacity) : null,
      ticket_url: form.ticket_url || null,
      description: form.description,
      image_url: form.image_url || null,
      image_shape: form.image_url ? form.image_shape : 'landscape',
      special_offer: form.special_offer?.trim() || null,
      tags: cleanTags(form.tags, form.category),
      features: form.features === null ? null : cleanFeatures(form.features),
    }
    const dates = editingId ? [form.date] : repeatDates(repeat, form.date, repeatUntil)
    try {
      if (editingId) {
        await updateEvent(editingId, fields)
        const later = applyToSeries ? laterInSeries(editingEvent) : []
        if (later.length) {
          await updateEventSeriesFrom(editingEvent.series_id, editingEvent.date, fields)
          setSuccess(`Updated this and ${later.length} later date${later.length === 1 ? '' : 's'}!`)
        } else {
          setSuccess('Event updated!')
        }
      } else if (dates.length > 1) {
        clearDraft(eventDraftKey)
        await createEventSeries(venue.id, fields, dates)
        setSuccess(`Posted ${dates.length} dates!`)
      } else {
        clearDraft(eventDraftKey)
        await createEvent(venue.id, fields)
        setSuccess('Event posted!')
      }
      await loadEvents(venue.id)
      setForm(BLANK_EVENT)
      setEditingId(null)
      setEditingEvent(null)
      reloadEvents()
      setTimeout(() => { setSuccess(null); setView('main') }, 1500)
    } catch {
      setError(editingId ? 'Could not update event.' : 'Could not post event. Please try again.')
    }
    setSaving(false)
  }

  function resetEventExtras() {
    setRepeat('none')
    setRepeatUntil('')
    setApplyToSeries(false)
    setEditingEvent(null)
    setSuccess(null)
    setError(null)
    setDraftRestored(false)
  }

  function startAddEvent() {
    // A new venue's events are mostly one kind; start from the last one used.
    const lastCategory = [...upcomingEvents, ...pastEvents]
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0]?.category
    setForm({ ...BLANK_EVENT, category: lastCategory || BLANK_EVENT.category })
    setEditingId(null)
    resetEventExtras()
    const draft = eventDraftKey && loadDraft(eventDraftKey)
    if (draft) {
      setForm({ ...BLANK_EVENT, ...draft.form })
      setRepeat(draft.repeat || 'none')
      setRepeatUntil(draft.repeatUntil || '')
      setDraftRestored(true)
    }
    setView('add')
  }

  function startEventAgain() {
    clearDraft(eventDraftKey)
    startAddEvent()
  }

  // Everything about the event except its date, as a new event. The usual
  // "same again next month" for anything that isn't a regular series.
  function duplicateEvent() {
    setForm(f => ({ ...f, date: '' }))
    setEditingId(null)
    resetEventExtras()
    setSuccess('Copied — pick a date and post.')
    window.scrollTo(0, 0)
  }

  // Dates in the same series after this one, from what the page has loaded.
  function laterInSeries(ev) {
    if (!ev?.series_id) return []
    return upcomingEvents.filter(e => e.series_id === ev.series_id && e.date > ev.date)
  }

  function handleEdit(ev) {
    setForm({
      name: ev.name,
      category: ev.category,
      date: ev.date,
      time: ev.time?.slice(0, 5) || '',
      end_time: ev.end_time?.slice(0, 5) || '',
      price: ev.price ?? '',
      capacity: ev.capacity ?? '',
      ticket_url: ev.ticket_url ?? '',
      description: ev.description ?? '',
      image_url: ev.image_url ?? '',
      special_offer: ev.special_offer ?? '',
      tags: ev.tags ?? [],
      features: ev.features ?? null,
      image_shape: ev.image_shape ?? 'landscape',
    })
    setEditingId(ev.id)
    resetEventExtras()
    setEditingEvent(ev)
    setView('add')
  }

  async function handleDelete(ev) {
    // Part of a run with dates still to come: ask which, in the row itself.
    if (laterInSeries(ev).length) { setPendingDelete(ev.id); return }
    if (!confirm('Delete this event?')) return
    await deleteOne(ev.id)
  }

  async function deleteOne(eventId) {
    setPendingDelete(null)
    await deleteEvent(eventId)
    setUpcomingEvents(prev => prev.filter(e => e.id !== eventId))
    setPastEvents(prev => prev.filter(e => e.id !== eventId))
    reloadEvents()
  }

  async function deleteFrom(ev) {
    setPendingDelete(null)
    await deleteEventSeriesFrom(ev.series_id, ev.date)
    await loadEvents(venue.id)
    reloadEvents()
  }

  function startEditVenue() {
    setVenueForm({
      name: venue.name,
      address: venue.address,
      phone: venue.phone ?? '',
      website: venue.website ?? '',
      capacity: venue.capacity ?? '',
      type: resolveVenueType(venue.type) || VENUE_TYPES[0],
      about: venue.about ?? '',
      instagram: venue.instagram ? `@${venue.instagram}` : '',
      opening_hours: venue.opening_hours ?? '',
      hours: venue.hours ?? null,
      kitchen_hours: venue.kitchen_hours ?? null,
      cover_image_url: venue.cover_image_url ?? '',
      features: venue.features ?? [],
      cover_shape: venue.cover_shape ?? 'landscape',
    })
    setGeocoded({ lat: venue.lat, lng: venue.lng, display: venue.address })
    setVenueError(null)
    setView('edit-venue')
  }

  function showTeam() {
    teamRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    teamRef.current?.querySelector('input')?.focus({ preventScroll: true })
  }

  function setVF(field) {
    return e => setVenueForm(f => ({ ...f, [field]: e.target.value }))
  }

  async function handleSaveVenue(e) {
    e.preventDefault()
    if (!geocoded) { setVenueError('Find your address and confirm the pin first.'); return }
    const instagram = normalizeInstagram(venueForm.instagram)
    if (instagram === false) { setVenueError("That Instagram name doesn't look right — just the handle, like @thecrookedlantern."); return }
    setSavingVenue(true)
    setVenueError(null)
    try {
      const updated = await updateVenue(venue.id, {
        name: venueForm.name,
        address: venueForm.address,
        lat: geocoded.lat,
        lng: geocoded.lng,
        phone: venueForm.phone || null,
        website: normalizeWebsite(venueForm.website),
        capacity: venueForm.capacity ? Number(venueForm.capacity) : null,
        type: venueForm.type,
        about: venueForm.about.trim() || null,
        instagram,
        hours: cleanWeek(venueForm.hours),
        kitchen_hours: cleanWeek(venueForm.kitchen_hours),
        // Superseded once the week is set; kept only as a fallback before that.
        opening_hours: hasHours(cleanWeek(venueForm.hours)) ? null : (venueForm.opening_hours.trim() || null),
        cover_image_url: venueForm.cover_image_url || null,
        cover_shape: venueForm.cover_image_url ? venueForm.cover_shape : 'landscape',
        features: cleanFeatures(venueForm.features),
      })
      setVenue(v => ({ ...v, ...updated }))
      setView('main')
    } catch (err) {
      console.error('updateVenue failed:', err)
      if (err.code === 'PGRST116') {
        // Update matched 0 rows — RLS silently blocked it, not a real "not found"
        setVenueError("You don't have permission to edit this venue's details. Only an Admin can — Events Managers can edit events but not venue details.")
      } else {
        setVenueError(err.message ? `Could not save: ${err.message}` : 'Could not save venue details. Please try again.')
      }
    }
    setSavingVenue(false)
  }

  async function handleInvite(e) {
    e.preventDefault()
    setInviting(true)
    setInviteError(null)
    try {
      await addVenueMember(venue.id, inviteEmail, inviteRole)
      const updated = await fetchVenueMembers(venue.id)
      setMembers(updated)
      setInviteEmail('')
    } catch (err) {
      setInviteError(err.message)
    }
    setInviting(false)
  }

  async function handleRemoveMember(userId) {
    if (!confirm('Remove this person from the venue?')) return
    await removeVenueMember(venue.id, userId)
    setMembers(prev => prev.filter(m => m.user_id !== userId))
  }

  async function handleChangeMemberRole(userId, newRole) {
    await updateMemberRole(venue.id, userId, newRole)
    setMembers(prev => prev.map(m => m.user_id === userId ? { ...m, role: newRole } : m))
  }

  function set(field) {
    return e => setForm(f => ({ ...f, [field]: e.target.value }))
  }

  if (notMine) {
    return (
      <div className="venue-page">
        <Header title="My Venues" />
        <div className="vm-empty">
          <p>Venue not found.</p>
          <button className="vl-add-btn" onClick={() => navigate(VENUE_HOME)}>← Back to My Venues</button>
        </div>
      </div>
    )
  }

  if (loading || !venue) {
    return (
      <div className="venue-page">
        <Header title="My Venues" />
        <p className="loading-text">Loading…</p>
      </div>
    )
  }

  const isAdmin = venue?.memberRole === 'admin'
  const user = getUser()
  const eventDraft = eventDraftKey ? loadDraft(eventDraftKey) : null
  const hasEventDraft = Boolean(eventDraft)

  // ── Event add/edit form ──────────────────────────────────────────────────
  if (view === 'add') {
    return (
      <div className="venue-page">
        <Header title={venue.name} />
        <div className="add-event-form">
          <button className="vp-back-link" onClick={() => { setView('main'); setEditingId(null); resetEventExtras() }}>← Back</button>
          {success && <div className="success-banner">🎉 {success}</div>}
          {error && <p className="form-error">{error}</p>}
          <div className="form-heading-row">
            <h3 className="section-heading">{editingId ? 'Edit Event' : 'New Event'}</h3>
            {editingId && (
              <div className="form-heading-actions">
                <button type="button" className="view-public-link" onClick={duplicateEvent}>
                  Duplicate
                </button>
                <button
                  type="button"
                  className="view-public-link"
                  onClick={() => navigate(`/manage/preview/event/${editingId}`)}
                >
                  Preview ↗
                </button>
              </div>
            )}
          </div>
          {editingId && stats[editingId] && (
            <EventStats stats={stats[editingId]} className="form-stats" />
          )}
          {draftRestored && !editingId && (
            <p className="draft-note">
              We've kept the event you were writing.
              <button type="button" onClick={startEventAgain}>Start again</button>
            </p>
          )}
          <form onSubmit={handleAddEvent}>
            <label>
              Event name
              <input required value={form.name} onChange={set('name')} placeholder="e.g. Open Mic Night" />
            </label>
            <label>
              Category
              <select value={form.category} onChange={set('category')}>
                {Object.entries(CATEGORIES).map(([key, cat]) => (
                  <option key={key} value={key}>{cat.label}</option>
                ))}
              </select>
            </label>
            <div className="form-field">
              <span className="form-label">Type of event <small>(optional, up to {MAX_EVENT_TAGS})</small></span>
              <TagPicker
                options={tagsForCategory(form.category)}
                value={cleanTags(form.tags, form.category)}
                onChange={tags => setForm(f => ({ ...f, tags }))}
                max={MAX_EVENT_TAGS}
              />
              <p className="form-note">Helps people find you in Advanced search.</p>
            </div>
            <div className="form-row">
              <label>
                Date
                <input type="date" required value={form.date} onChange={set('date')} />
              </label>
              <label>
                Start time
                <input type="time" required value={form.time} onChange={set('time')} />
              </label>
            </div>
            {!editingId && (
              <div className="repeat-box">
                <div className="form-row">
                  <label>
                    Repeats
                    <select
                      value={repeat}
                      onChange={e => {
                        setRepeat(e.target.value)
                        if (!repeatUntil) setRepeatUntil(defaultUntil(form.date))
                      }}
                    >
                      {REPEAT_OPTIONS.map(r => (
                        <option key={r} value={r}>
                          {{ none: "Doesn't repeat", weekly: 'Weekly', fortnightly: 'Fortnightly', monthly: 'Monthly' }[r]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {repeat !== 'none' && (
                    <label>
                      Until
                      <input
                        type="date"
                        required
                        value={repeatUntil}
                        min={form.date || undefined}
                        max={maxUntil(form.date) || undefined}
                        onChange={e => setRepeatUntil(e.target.value)}
                      />
                    </label>
                  )}
                </div>
                {repeat !== 'none' && (
                  form.date ? (
                    <p className="form-note">
                      {describeRepeat(repeat, form.date)} · {repeatDates(repeat, form.date, repeatUntil).length} dates.
                      Each one is listed separately, and you can change or cancel any of them later.
                    </p>
                  ) : (
                    <p className="form-note">Pick the first date above.</p>
                  )
                )}
              </div>
            )}
            <div className="form-row">
              <label>
                End time (optional)
                <input type="time" value={form.end_time} onChange={set('end_time')} />
              </label>
              {/* An end before the start is a night running past midnight, not
                  a mistake — say so, rather than rejecting it. */}
              {endsNextDay(form.time, form.end_time) && (
                <p className="form-note">Ends {form.end_time} the next day.</p>
              )}
            </div>
            <div className="form-row">
              <label>
                Ticket price (£)
                <input type="number" min="0" value={form.price} onChange={set('price')} placeholder="0 = Free" />
              </label>
              <label>
                Capacity
                <input type="number" min="1" value={form.capacity} onChange={set('capacity')} placeholder="Optional" />
              </label>
            </div>
            <label>
              Ticket link (optional)
              <input type="url" value={form.ticket_url} onChange={set('ticket_url')} placeholder="https://..." />
            </label>
            <PhotoField
              label="Event image (optional)"
              value={form.image_url}
              onChange={url => setForm(f => ({ ...f, image_url: url }))}
              shape={form.image_shape}
              onShapeChange={image_shape => setForm(f => ({ ...f, image_shape }))}
              onBusyChange={setUploading}
              onError={setError}
            />
            <label>
              Description
              <textarea required value={form.description} onChange={set('description')} rows={4} placeholder="Tell people what to expect..." />
            </label>
            <label>
              Special offer (optional)
              <input value={form.special_offer} onChange={set('special_offer')} placeholder="e.g. 2-for-1 drinks before 9pm" />
            </label>
            <div className="form-field">
              <span className="form-label">Venue features at this event</span>
              <TagPicker
                options={VENUE_FEATURES}
                value={form.features ?? venue.features ?? []}
                onChange={features => setForm(f => ({ ...f, features }))}
              />
              <p className="form-note">
                {form.features === null ? (
                  <>Same as your venue. Change any for just this event (e.g. beer garden closed).</>
                ) : (
                  <>
                    Set for this event only.
                    <button type="button" className="tp-reset" onClick={() => setForm(f => ({ ...f, features: null }))}>
                      Use my venue's features
                    </button>
                  </>
                )}
              </p>
            </div>
            {editingId && laterInSeries(editingEvent).length > 0 && (
              <label className="check-row">
                <input type="checkbox" checked={applyToSeries} onChange={e => setApplyToSeries(e.target.checked)} />
                <span>
                  Also change the {laterInSeries(editingEvent).length} later date{laterInSeries(editingEvent).length === 1 ? '' : 's'} in this series
                  <small>Everything except the date is copied to them.</small>
                </span>
              </label>
            )}
            <button type="submit" className="post-btn" disabled={saving || uploading}>
              {saving ? 'Saving…'
                : editingId ? 'Save Changes'
                : repeat !== 'none' && form.date ? `Post ${repeatDates(repeat, form.date, repeatUntil).length} dates`
                : 'Post Event'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  // ── Edit venue details ────────────────────────────────────────────────────
  if (view === 'edit-venue' && venueForm) {
    return (
      <div className="venue-page">
        <Header title={venue.name} />
        <div className="add-event-form">
          <button className="vp-back-link" onClick={() => setView('main')}>← Back</button>
          {venueError && <p className="form-error">{venueError}</p>}
          <h3 className="section-heading">Edit Venue</h3>
          <form onSubmit={handleSaveVenue}>
            <label>
              Venue name
              <input required value={venueForm.name} onChange={setVF('name')} placeholder="e.g. The Crooked Lantern" />
            </label>
            <AddressPicker
              address={venueForm.address}
              onAddressChange={next => setVenueForm(f => ({ ...f, address: next }))}
              value={geocoded}
              onChange={setGeocoded}
            />
            <label>
              Venue type
              <select value={venueForm.type} onChange={setVF('type')}>
                {venueTypeOptions(venue.type).map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <div className="form-row">
              <label>
                Phone (optional)
                <input value={venueForm.phone} onChange={setVF('phone')} placeholder="e.g. 020 7946 0000" />
              </label>
              <label>
                Capacity (optional)
                <input type="number" min="1" value={venueForm.capacity} onChange={setVF('capacity')} placeholder="e.g. 200" />
              </label>
            </div>
            <label>
              Website (optional)
              <input value={venueForm.website} onChange={setVF('website')} placeholder="e.g. example.com" />
            </label>
            <h4 className="form-subheading">Your public page</h4>
            <p className="form-note">What customers see when they tap your venue. All optional, but a photo and a line about you make a big difference.</p>
            <PhotoField
              label="Cover photo"
              value={venueForm.cover_image_url}
              onChange={url => setVenueForm(f => ({ ...f, cover_image_url: url }))}
              shape={venueForm.cover_shape}
              onShapeChange={cover_shape => setVenueForm(f => ({ ...f, cover_shape }))}
              onBusyChange={setUploadingCover}
              onError={setVenueError}
            />
            <label>
              About
              <textarea
                value={venueForm.about}
                onChange={setVF('about')}
                rows={3}
                maxLength={500}
                placeholder="e.g. Proper local with a beer garden, Sky Sports on three screens and a quiz every Tuesday."
              />
            </label>
            <div className="form-row">
              <label>
                Instagram
                <input value={venueForm.instagram} onChange={setVF('instagram')} placeholder="@yourvenue" autoCapitalize="none" autoCorrect="off" />
              </label>
            </div>
            <div className="form-field">
              <span className="form-label">Features</span>
              <p className="form-note">Tick what you have. Customers can search for these, and they show on your events too.</p>
              {FEATURE_GROUPS.map(g => (
                <div key={g.key}>
                  <p className="tp-group">{g.label}</p>
                  <TagPicker
                    options={VENUE_FEATURES.filter(f => f.group === g.key)}
                    value={venueForm.features}
                    onChange={features => setVenueForm(f => ({ ...f, features }))}
                  />
                </div>
              ))}
            </div>
            <HoursEditor
              label="Opening times"
              hint="Your usual week. Customers see whether you're open now."
              value={venueForm.hours}
              onChange={hours => setVenueForm(f => ({ ...f, hours }))}
              addLabel="Add opening times"
              removeLabel="Remove opening times"
            />
            {!venueForm.hours && venueForm.opening_hours && (
              <p className="form-note">Showing your old hours for now: “{venueForm.opening_hours}”. Add opening times to replace them.</p>
            )}
            <HoursEditor
              label="Kitchen times"
              hint="When you serve food. Leave off if you don't."
              value={venueForm.kitchen_hours}
              onChange={kitchen_hours => setVenueForm(f => ({ ...f, kitchen_hours }))}
              addLabel="Add kitchen times"
              removeLabel="Remove kitchen times"
              defaults={['12:00', '21:00']}
            />
            <button type="submit" className="post-btn" disabled={savingVenue || !geocoded || uploadingCover}>
              {savingVenue ? 'Saving…' : 'Save changes'}
            </button>
          </form>

          <DeleteVenueZone
            venue={venue}
            eventCount={upcomingEvents.length + pastEvents.length}
            onDeleted={() => { reloadEvents(); navigate(VENUE_HOME, { replace: true }) }}
          />
        </div>
      </div>
    )
  }

  // ── Main per-venue page ────────────────────────────────────────────────────
  return (
    <div className="venue-page">
      <Header title={venue.name}>
        {/* "Verified" was true of every venue you can open here, so it told
            you nothing. What you actually want at a glance is whether there
            is anything listed. */}
        <span className={`venue-stat-badge ${upcomingEvents.length === 0 ? 'is-empty' : ''}`}>
          {upcomingEvents.length === 0
            ? 'No events yet'
            : `${upcomingEvents.length} upcoming`}
        </span>
      </Header>

      <button className="vp-back-link vp-back-pad" onClick={() => navigate(VENUE_HOME)}>← My Venues</button>

      {/* Directly above the subscription card, so the warning and the button
          that resolves it read as one block. */}
      {isAdmin && <VenueAttention venue={venue} />}

      {isAdmin && (
        <VenueChecklist
          venue={venue}
          hasEvents={upcomingEvents.length + pastEvents.length > 0}
          hasTeam={members.length > 1}
          onAddEvent={startAddEvent}
          onEditProfile={startEditVenue}
          onAddTeam={showTeam}
        />
      )}

      {/* WhatsOn?'s check before the venue goes on the map — whole team */}
      <VenueReviewCard venue={venue} onVenueChange={mergeVenue} />

      {/* Billing — admin only, once payments are switched on, or while a
          subscription from before is still live so it can be cancelled */}
      {isAdmin && (PAYMENTS_ENABLED || hasLiveStripeSubscription(venue)) && (
        <VenueBillingCard
          venue={venue}
          onVenueChange={mergeVenue}
          arrival={arrivalRef.current}
          emailedTo={location.state?.emailedTo}
        />
      )}

      {/* Venue details */}
      <div className="vm-section">
        <div className="vm-section-head">
          <h2 className="vm-section-title">Venue Details</h2>
          {isAdmin && (
            <button className="vm-edit-btn" onClick={startEditVenue}>Edit</button>
          )}
        </div>
        <div className="vm-detail-row">
          <span className="vm-detail-label">Type</span>
          <span className="vm-detail-value">{resolveVenueType(venue.type) || '—'}</span>
        </div>
        <div className="vm-detail-row">
          <span className="vm-detail-label">Address</span>
          <a className="vm-detail-value vm-detail-link"
            href={`https://maps.google.com/?q=${venue.lat},${venue.lng}`}
            target="_blank" rel="noopener noreferrer">
            {venue.address}
          </a>
        </div>
        {venue.phone && (
          <div className="vm-detail-row">
            <span className="vm-detail-label">Phone</span>
            <a className="vm-detail-value vm-detail-link" href={`tel:${venue.phone}`}>{venue.phone}</a>
          </div>
        )}
        {venue.website && (
          <div className="vm-detail-row">
            <span className="vm-detail-label">Website</span>
            <a className="vm-detail-value vm-detail-link" href={venue.website} target="_blank" rel="noopener noreferrer">
              {venue.website.replace(/^https?:\/\//i, '')}
            </a>
          </div>
        )}
        {venue.capacity && (
          <div className="vm-detail-row">
            <span className="vm-detail-label">Capacity</span>
            <span className="vm-detail-value">{venue.capacity.toLocaleString()}</span>
          </div>
        )}
        {venue.instagram && (
          <div className="vm-detail-row">
            <span className="vm-detail-label">Instagram</span>
            <a className="vm-detail-value vm-detail-link" href={`https://instagram.com/${venue.instagram}`} target="_blank" rel="noopener noreferrer">
              @{venue.instagram}
            </a>
          </div>
        )}
        <div className="vm-hours">
          <OpeningHours venue={venue} compact />
        </div>
        {venue.about && <p className="vm-about">{venue.about}</p>}
        {venue.cover_image_url && (
          <div className="vm-cover" style={{ backgroundImage: `url(${venue.cover_image_url})` }} role="img" aria-label="Cover photo" />
        )}
        <button className="vm-public-link" onClick={() => navigate(`/manage/preview/venue/${venue.id}`)}>
          See your public page ↗
        </button>
      </div>

      {/* Specials — any member, Events Managers included */}
      <div className="vm-section">
        <h2 className="vm-section-title">Food &amp; Drink Specials</h2>
        <div className="vm-specials">
          <SpecialsManager venueId={venue.id} />
        </div>
      </div>

      {/* Team — admin only */}
      {isAdmin && (
        <div className="vm-section" ref={teamRef}>
          <h2 className="vm-section-title">Team</h2>
          {members.map(m => (
            <div key={m.user_id} className="vm-member-row">
              <span className="vm-member-email">{m.email}</span>
              <div className="vm-member-controls">
                {m.user_id === user?.id ? (
                  <span className={`vm-member-badge ${m.role === 'admin' ? 'is-admin' : 'is-manager'}`}>
                    {m.role === 'admin' ? 'Admin (you)' : 'Events Manager (you)'}
                  </span>
                ) : (
                  <>
                    <select
                      className="vm-role-select"
                      value={m.role}
                      onChange={e => handleChangeMemberRole(m.user_id, e.target.value)}
                    >
                      <option value="admin">Admin</option>
                      <option value="events_manager">Events Manager</option>
                    </select>
                    <button className="vm-member-remove" onClick={() => handleRemoveMember(m.user_id)} aria-label="Remove">✕</button>
                  </>
                )}
              </div>
            </div>
          ))}
          <form className="vm-invite-form" onSubmit={handleInvite}>
            <input
              type="email"
              className="vm-invite-email"
              placeholder="their@email.com"
              value={inviteEmail}
              onChange={e => setInviteEmail(e.target.value)}
              required
            />
            <select className="vm-role-select" value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
              <option value="events_manager">Events Manager</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit" className="vm-invite-btn" disabled={inviting}>
              {inviting ? '…' : 'Add'}
            </button>
          </form>
          {inviteError && <p className="vm-invite-error">{inviteError}</p>}
        </div>
      )}

      {/* Totals across every event, past and upcoming */}
      {upcomingEvents.length + pastEvents.length > 0 && (
        <AudienceTotals stats={stats} />
      )}

      {/* Events */}
      <div className="venue-tabs">
        <button className={`vtab ${eventTab === 'upcoming' ? 'active' : ''}`} onClick={() => setEventTab('upcoming')}>
          Upcoming
        </button>
        <button className={`vtab ${eventTab === 'past' ? 'active' : ''}`} onClick={() => setEventTab('past')}>
          Past Events
        </button>
      </div>

      <div className="venue-dashboard">
        {hasEventDraft && (
          <p className="draft-note">
            <span>Unfinished event: <strong>{eventDraft.form?.name?.trim() || 'untitled'}</strong></span>
            <button type="button" onClick={startAddEvent}>Carry on</button>
          </p>
        )}
        {events.length === 0 ? (
          <div className="no-events">
            {eventTab === 'upcoming' ? (
              <>
                <p>No upcoming events listed.</p>
                <button className="add-first-btn" onClick={startAddEvent}>{hasEventDraft ? '+ Carry on with your event' : '+ Add your first event'}</button>
              </>
            ) : (
              <p>No past events yet.</p>
            )}
          </div>
        ) : (
          <div className="event-rows">
            {events.map(event => {
              const cat = getCategory(event.category)
              const dateLabel = new Date(event.date + 'T00:00:00').toLocaleDateString('en-GB', {
                weekday: 'short', day: 'numeric', month: 'short',
              })
              if (pendingDelete === event.id) {
                return (
                  <div key={event.id} className="venue-event-row vc-confirm">
                    <span className="vc-confirm-text">Delete {event.name} on {dateLabel}…</span>
                    <div className="vc-confirm-actions">
                      <button onClick={() => deleteOne(event.id)}>Just this date</button>
                      <button onClick={() => deleteFrom(event)}>This and {laterInSeries(event).length} later</button>
                      <button className="is-quiet" onClick={() => setPendingDelete(null)}>Cancel</button>
                    </div>
                  </div>
                )
              }
              return (
                <div key={event.id} className="venue-event-row">
                  <button
                    className="vc-open"
                    onClick={() => handleEdit(event)}
                    aria-label={`Edit ${event.name}`}
                  >
                    <span className="vc-dot" style={{ background: cat.color }} />
                    <span className="vc-info">
                      <span className="vc-name">{event.name}</span>
                      <span className="vc-meta">
                        <span className="vc-cat" style={{ color: cat.color }}>{cat.label}</span>
                        &nbsp;·&nbsp;{dateLabel}
                        &nbsp;·&nbsp;{formatTimeRange(event.time?.slice(0, 5), event.end_time?.slice(0, 5))}
                        &nbsp;·&nbsp;{Number(event.price) === 0 ? 'Free' : `£${event.price}`}
                        {event.series_id && <>&nbsp;·&nbsp;<span className="vc-repeat" title="Part of a repeating series">↻</span></>}
                      </span>
                      {stats[event.id] && <EventStats stats={stats[event.id]} />}
                    </span>
                  </button>
                  <button className="delete-event-btn" onClick={() => handleDelete(event)} aria-label="Delete event">✕</button>
                </div>
              )
            })}
          </div>
        )}

        {eventTab === 'upcoming' && (
          <button className="add-event-fab" onClick={startAddEvent}>{hasEventDraft ? '+ Carry on with your draft event' : '+ Add Event'}</button>
        )}
      </div>
    </div>
  )
}

function plural(n, one, many = `${one}s`) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`
}

// "23 views · 14 saved · 6 going" under an event.
function EventStats({ stats, className = '' }) {
  return (
    <span className={`vc-stats ${className}`}>
      {plural(stats.views, 'view')} · {stats.saves.toLocaleString()} saved · {stats.going.toLocaleString()} going
    </span>
  )
}

function AudienceTotals({ stats }) {
  const rows = Object.values(stats)
  const sum = key => rows.reduce((n, r) => n + (r[key] || 0), 0)
  const items = [
    { label: 'Views', value: sum('views'), hint: 'times your events were opened' },
    { label: 'Saved', value: sum('saves'), hint: 'people saved an event' },
    { label: 'Going', value: sum('going'), hint: 'said they are going' },
  ]
  return (
    <div className="vm-totals" aria-label="Your audience, all events">
      {items.map(i => (
        <div key={i.label} className="vm-total">
          <span className="vm-total-value">{i.value.toLocaleString()}</span>
          <span className="vm-total-label">{i.label}</span>
        </div>
      ))}
      <p className="vm-totals-note">Across all your events so far. Views by your own team aren't counted.</p>
    </div>
  )
}

// Deleting a venue is the one thing on this page that cannot be undone, so it
// sits apart at the bottom of the edit screen and asks for the venue's name.
function DeleteVenueZone({ venue, eventCount, onDeleted }) {
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(null)
  const matches = typed.trim().toLowerCase() === venue.name.trim().toLowerCase()

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      await deleteVenue(venue.id)
      onDeleted()
    } catch (err) {
      setError(err.message || 'Could not delete the venue. Please try again.')
      setDeleting(false)
    }
  }

  function cancel() {
    setConfirming(false)
    setTyped('')
    setError(null)
  }

  return (
    <section className="vm-danger">
      <h4 className="vm-danger-title">Delete venue</h4>
      {!confirming ? (
        <>
          <p className="vm-danger-text">
            Removes {venue.name} from WhatsOn? for good, with all its events and its team. This cannot be undone.
          </p>
          <button type="button" className="vm-danger-btn" onClick={() => setConfirming(true)}>
            Delete this venue
          </button>
        </>
      ) : (
        <>
          <p className="vm-danger-text">This will permanently remove:</p>
          <ul className="vm-danger-list">
            <li>The venue and its public page</li>
            {eventCount > 0 && (
              <li>{eventCount === 1 ? 'Its 1 event' : `All ${eventCount} of its events`}, past and upcoming</li>
            )}
            <li>Your team's access, and anyone's saves of its events</li>
          </ul>
          <label className="vm-danger-confirm">
            Type <strong>{venue.name}</strong> to confirm
            <input
              value={typed}
              onChange={e => setTyped(e.target.value)}
              autoComplete="off"
              placeholder={venue.name}
            />
          </label>
          {error && <p className="vm-danger-error">{error}</p>}
          <div className="vm-danger-actions">
            <button type="button" className="vm-danger-cancel" onClick={cancel} disabled={deleting}>Cancel</button>
            <button type="button" className="vm-danger-btn" onClick={handleDelete} disabled={!matches || deleting}>
              {deleting ? 'Deleting…' : 'Delete for ever'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
