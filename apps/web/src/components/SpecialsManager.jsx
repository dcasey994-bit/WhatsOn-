import { useState, useEffect, useCallback } from 'react'
import { SPECIAL_KINDS, kindInfo, fetchVenueSpecials, saveSpecial, deleteSpecial } from '../data/specials.js'
import { DAYS, DAY_SHORT } from '../data/openingHours.js'
import { todayKey } from '../data/dateFilter.js'
import SpecialsList from './SpecialsList.jsx'
import './Specials.css'

const BLANK = {
  kind: 'happy_hour', name: 'Happy hour', details: '', price: '',
  repeats: 'weekly', days: ['mon', 'tue', 'wed', 'thu', 'fri'], on_date: '',
  start_time: '17:00', end_time: '19:00',
}

// The venue's Food & Drink Specials, on its dashboard. Any member of the
// venue — Admin or Events Manager — can add, change and remove them.
export default function SpecialsManager({ venueId }) {
  const [specials, setSpecials] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [form, setForm] = useState(null)        // null = closed
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(() => {
    fetchVenueSpecials(venueId)
      .then(setSpecials)
      .catch(() => setError('Could not load your specials.'))
      .finally(() => setLoaded(true))
  }, [venueId])

  useEffect(() => { load() }, [load])

  const set = patch => setForm(f => ({ ...f, ...patch }))

  function startAdd() {
    setForm(BLANK)
    setEditingId(null)
    setError(null)
  }

  function startEdit(s) {
    setForm({
      kind: s.kind, name: s.name, details: s.details ?? '', price: s.price ?? '',
      repeats: s.repeats, days: s.days ?? [], on_date: s.on_date ?? '',
      start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5),
    })
    setEditingId(s.id)
    setError(null)
  }

  // Picking a type fills the name, unless they've written their own.
  function pickKind(kind) {
    const wasDefault = !form.name.trim() || SPECIAL_KINDS.some(k => k.label === form.name)
    set({ kind, ...(wasDefault ? { name: kindInfo(kind).label } : {}) })
  }

  async function handleSave(e) {
    e.preventDefault()
    if (form.repeats === 'weekly' && !form.days.length) { setError('Pick at least one day.'); return }
    if (form.repeats === 'once' && !form.on_date) { setError('Pick the date.'); return }
    if (form.start_time === form.end_time) { setError('The start and end times are the same.'); return }
    setSaving(true)
    setError(null)
    try {
      await saveSpecial(venueId, {
        kind: form.kind,
        name: form.name.trim(),
        details: form.details.trim() || null,
        price: form.price === '' ? null : Number(form.price),
        repeats: form.repeats,
        days: form.repeats === 'weekly' ? DAYS.filter(d => form.days.includes(d)) : [],
        on_date: form.repeats === 'once' ? form.on_date : null,
        start_time: form.start_time,
        end_time: form.end_time,
      }, editingId)
      setForm(null)
      setEditingId(null)
      load()
    } catch {
      setError('Could not save the special. Please try again.')
    }
    setSaving(false)
  }

  async function handleDelete(s) {
    if (!window.confirm(`Remove "${s.name}"?`)) return
    try {
      await deleteSpecial(s.id)
      load()
    } catch {
      setError('Could not remove the special.')
    }
  }

  const overnight = form && form.start_time && form.end_time && form.end_time < form.start_time

  return (
    <div className="sp-manager">
      {loaded && !specials.length && !form && (
        <p className="sp-empty">Regular deals: happy hours, 2-for-1s, set menus, Sunday roasts… Customers see them on your page, and on the map card while they're on. Tastings, supper clubs and other hosted nights go in as Food &amp; Drink events.</p>
      )}
      <SpecialsList
        specials={specials.filter(s => s.id !== editingId)}
        actions={s => (
          <>
            <button type="button" onClick={() => startEdit(s)}>Edit</button>
            <button type="button" className="is-danger" onClick={() => handleDelete(s)}>Remove</button>
          </>
        )}
      />

      {form ? (
        <form className="sp-form" onSubmit={handleSave}>
          <div>
            <p className="sp-label">Type</p>
            <div className="sp-seg">
              {SPECIAL_KINDS.map(k => (
                <button key={k.key} type="button" className={form.kind === k.key ? 'is-on' : ''} onClick={() => pickKind(k.key)}>
                  {k.icon} {k.label}
                </button>
              ))}
            </div>
          </div>
          <label>
            Name
            <input required maxLength={80} value={form.name} onChange={e => set({ name: e.target.value })} placeholder="e.g. Happy hour" />
          </label>
          <label>
            Details (optional)
            <textarea rows={2} maxLength={300} value={form.details} onChange={e => set({ details: e.target.value })} placeholder="e.g. 2-for-1 cocktails, house wine £5 a glass" />
          </label>
          <label>
            Price £ (optional)
            <input type="number" min="0" step="0.5" value={form.price} onChange={e => set({ price: e.target.value })} placeholder="e.g. 35 for a set menu" />
          </label>
          <div>
            <p className="sp-label">When</p>
            <div className="sp-seg">
              <button type="button" className={form.repeats === 'weekly' ? 'is-on' : ''} onClick={() => set({ repeats: 'weekly' })}>Every week</button>
              <button type="button" className={form.repeats === 'once' ? 'is-on' : ''} onClick={() => set({ repeats: 'once' })}>One date</button>
            </div>
          </div>
          {form.repeats === 'weekly' ? (
            <div className="sp-seg" role="group" aria-label="Days">
              {DAYS.map(d => {
                const on = form.days.includes(d)
                return (
                  <button key={d} type="button" className={on ? 'is-on' : ''} aria-pressed={on}
                    onClick={() => set({ days: on ? form.days.filter(x => x !== d) : [...form.days, d] })}>
                    {DAY_SHORT[d]}
                  </button>
                )
              })}
            </div>
          ) : (
            <label>
              Date
              <input type="date" required min={todayKey()} value={form.on_date} onChange={e => set({ on_date: e.target.value })} />
            </label>
          )}
          <div className="sp-row">
            <label>From<input type="time" required value={form.start_time} onChange={e => set({ start_time: e.target.value })} /></label>
            <label>Until<input type="time" required value={form.end_time} onChange={e => set({ end_time: e.target.value })} /></label>
          </div>
          {overnight && <p className="sp-hint">Ends {form.end_time} the next day.</p>}
          {error && <p className="sp-error">{error}</p>}
          <div className="sp-form-actions">
            <button type="submit" className="sp-save" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save special' : 'Add special'}</button>
            <button type="button" className="sp-cancel" onClick={() => { setForm(null); setEditingId(null); setError(null) }}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          {error && <p className="sp-error">{error}</p>}
          <button type="button" className="sp-add" onClick={startAdd}>+ Add a special</button>
        </>
      )}
    </div>
  )
}
