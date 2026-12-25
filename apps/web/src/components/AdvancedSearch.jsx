import { track } from '../lib/analytics.js'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  EMPTY, getAdvanced, setAdvanced, activeCount, summary, updateAdvanced, resetAdvanced,
  shortDate, TIME_OPTIONS, PRICE_OPTIONS, ENTRY_OPTIONS, DISTANCE_OPTIONS,
} from '../data/advancedSearch.js'
import { todayKey } from '../data/dateFilter.js'
import { CATEGORIES } from '../data/events.js'
import { EVENT_TAGS, VENUE_FEATURES, FEATURE_GROUPS } from '../data/tags.js'
import { SPECIAL_KINDS } from '../data/specials.js'
import './AdvancedSearch.css'

// The button that opens Advanced search: only the 🔍 (owner's choice), green when
// filters are on. AdvancedSummary says which.
export function AdvancedButton({ state, mode, onClick, className = '' }) {
  const n = activeCount(state, mode)
  return (
    <button
      type="button"
      className={`adv-button ${n ? 'is-on' : ''} ${className}`}
      onClick={onClick}
      aria-label={n ? `Advanced search, ${n} on` : 'Advanced search'}
      title="Advanced search"
    >
      <span aria-hidden="true">🔍</span>
    </button>
  )
}

// The line under the filters saying what is on, each with its own ✕.
export function AdvancedSummary({ state, mode }) {
  const items = summary(state, mode)
  if (!items.length) return null
  return (
    <div className="adv-summary">
      {items.map(item => (
        <button key={item.id} type="button" className="adv-summary-chip" onClick={() => updateAdvanced(item.clear)}>
          {item.text} <span aria-hidden="true">✕</span>
          <span className="sr-only">Remove</span>
        </button>
      ))}
      <button type="button" className="adv-summary-clear" onClick={resetAdvanced}>Clear all</button>
    </div>
  )
}

function Chips({ options, value, onChange, multi = false }) {
  return (
    <div className="adv-chips">
      {options.map(([key, text]) => {
        const on = multi ? value.includes(key) : value === key
        return (
          <button
            key={String(key)}
            type="button"
            className={`adv-chip ${on ? 'is-on' : ''}`}
            aria-pressed={on}
            onClick={() => {
              if (multi) onChange(on ? value.filter(v => v !== key) : [...value, key])
              else onChange(on ? null : key)
            }}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}

// One day, today or later. The phone's own date picker sits invisibly over a
// button of ours, because an empty date box is blank on iPhones.
function DatePick({ value, onChange }) {
  const day = value && value !== 'any' ? value : ''
  const today = todayKey()
  return (
    <div className="adv-date-row">
      <label className={`adv-date ${day ? 'is-on' : ''}`}>
        <span aria-hidden="true">📅 {day ? shortDate(day) : 'Pick a date'}</span>
        <input
          type="date"
          aria-label="Pick a date"
          min={today}
          value={day}
          onClick={e => { try { e.currentTarget.showPicker() } catch { /* it opens by itself */ } }}
          onChange={e => onChange(e.target.value >= today ? e.target.value : null)}
        />
      </label>
      {day && <button type="button" className="adv-date-clear" onClick={() => onChange(null)} aria-label="Clear the date">✕</button>}
    </div>
  )
}

function Toggle({ on, onChange, children }) {
  return (
    <button type="button" className={`adv-chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      {children}
    </button>
  )
}

function Section({ title, open, onToggle, count, children }) {
  return (
    <section className={`adv-section ${open ? 'is-open' : ''}`}>
      <button type="button" className="adv-section-head" onClick={onToggle} aria-expanded={open}>
        <span className="adv-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
        {title}
        {count > 0 && <span className="adv-section-count">{count}</span>}
      </button>
      {open && <div className="adv-section-body">{children}</div>}
    </section>
  )
}

function Row({ label, hint, children }) {
  return (
    <div className="adv-row">
      <p className="adv-row-label">{label}{hint && <small> · {hint}</small>}</p>
      {children}
    </div>
  )
}

/**
 * The Advanced search screen. Changes are a draft until "Show N events";
 * ← closes without applying.
 *
 * countFor(draft) → how many results the draft gives, for the live count.
 * areas: the areas the loaded events/venues are in, so no chip is a dead end.
 */
export default function AdvancedSearch({ mode, onClose, countFor, areas, venueTypes, locationOn, onRequestLocation }) {
  const ev = mode === 'events'
  const [d, setD] = useState(() => getAdvanced())
  const [open, setOpen] = useState(() => ev
    ? { when: true, what: true }
    : { where: true, venue: true })
  const set = patch => setD(prev => ({ ...prev, ...patch }))
  const toggle = key => setOpen(o => ({ ...o, [key]: !o[key] }))
  const count = countFor(d)
  const noun = ev ? (count === 1 ? 'event' : 'events') : (count === 1 ? 'venue' : 'venues')
  const n = k => summary({ ...EMPTY, ...k }, mode).length

  function apply() {
    setAdvanced(d)
    // Which filters, and the choices from our own lists.
    const used = Object.keys(EMPTY).filter(k => Array.isArray(d[k]) ? d[k].length : d[k])
    if (used.length) {
      track('filter_used', {
        filter: 'advanced', used, view: mode, found: count > 0,
        tags: d.tags, features: d.features, areas: d.areas, specials: d.specialKinds,
      })
    }
    onClose()
  }

  return createPortal(
    <div className="adv-screen" role="dialog" aria-modal="true" aria-label="Advanced search">
      <div className="adv-panel">
        <header className="adv-header">
          <button type="button" className="adv-back" onClick={onClose} aria-label="Close without applying">←</button>
          <h2>Advanced search</h2>
          <button type="button" className="adv-reset" onClick={() => setD(EMPTY)}>Reset</button>
        </header>

        <div className="adv-scroll">
          {ev && (
            <Section title="When" open={open.when} onToggle={() => toggle('when')}
              count={n({ dates: d.dates, times: d.times })}>
              <Row label="Date">
                <DatePick value={d.dates} onChange={dates => set({ dates })} />
              </Row>
              <Row label="Time">
                <Chips multi options={TIME_OPTIONS} value={d.times} onChange={times => set({ times })} />
              </Row>
            </Section>
          )}

          {ev && (
            <Section title="What" open={open.what} onToggle={() => toggle('what')} count={d.tags.length}>
              <p className="adv-note">The category chips on the page still apply.</p>
              {Object.entries(CATEGORIES).map(([key, cat]) => (
                <Row key={key} label={cat.label}>
                  <Chips multi
                    options={EVENT_TAGS.filter(t => t.category === key).map(t => [t.key, `${t.icon} ${t.label}`])}
                    value={d.tags} onChange={tags => set({ tags })} />
                </Row>
              ))}
              <Row label="Any event">
                <Chips multi
                  options={EVENT_TAGS.filter(t => t.category === null).map(t => [t.key, `${t.icon} ${t.label}`])}
                  value={d.tags} onChange={tags => set({ tags })} />
              </Row>
            </Section>
          )}

          <Section title="Where" open={open.where} onToggle={() => toggle('where')}
            count={d.areas.length + (d.distance ? 1 : 0)}>
            {areas.length > 0 && (
              <Row label="Area">
                <Chips multi options={areas.map(a => [a, a])} value={d.areas} onChange={areas => set({ areas })} />
              </Row>
            )}
            <Row label="Distance from me">
              {locationOn ? (
                <Chips options={DISTANCE_OPTIONS} value={d.distance} onChange={distance => set({ distance })} />
              ) : (
                <button type="button" className="adv-location" onClick={onRequestLocation}>
                  📍 Turn on location to use this
                </button>
              )}
            </Row>
          </Section>

          {ev && (
            <Section title="Price & entry" open={open.price} onToggle={() => toggle('price')}
              count={(d.price !== null ? 1 : 0) + d.entry.length + (d.offer ? 1 : 0)}>
              <Row label="Price">
                <Chips options={PRICE_OPTIONS} value={d.price} onChange={price => set({ price })} />
              </Row>
              <Row label="Entry">
                <Chips multi options={ENTRY_OPTIONS} value={d.entry} onChange={entry => set({ entry })} />
              </Row>
              <Row label="Offers">
                <div className="adv-chips">
                  <Toggle on={d.offer} onChange={offer => set({ offer })}>🎉 Has a special offer</Toggle>
                </div>
              </Row>
            </Section>
          )}

          <Section title="Venue" open={open.venue} onToggle={() => toggle('venue')}
            count={d.venueTypes.length + d.features.length + (ev && d.food ? 1 : 0) + (d.openLate ? 1 : 0)}>
            {venueTypes.length > 1 && (
              <Row label="Venue type">
                <Chips multi options={venueTypes.map(t => [t, t])} value={d.venueTypes} onChange={venueTypes => set({ venueTypes })} />
              </Row>
            )}
            {FEATURE_GROUPS.map(g => (
              <Row key={g.key} label={g.label} hint={g.key === 'venue' ? 'venues must have all you pick' : null}>
                <Chips multi
                  options={VENUE_FEATURES.filter(f => f.group === g.key).map(f => [f.key, `${f.icon} ${f.label}`])}
                  value={d.features} onChange={features => set({ features })} />
              </Row>
            ))}
            <Row label="Opening times" hint="only venues that have added their times">
              <div className="adv-chips">
                {ev && <Toggle on={d.food} onChange={food => set({ food })}>🍽 Kitchen open during the event</Toggle>}
                <Toggle on={d.openLate} onChange={openLate => set({ openLate })}>🌙 Open after 23:00</Toggle>
              </div>
            </Row>
          </Section>

          <Section title="Food & Drink Specials" open={open.specials} onToggle={() => toggle('specials')}
            count={d.specialKinds.length + (ev ? (d.specialDuring ? 1 : 0) : (d.specialNow ? 1 : 0))}>
            <Row label="Type" hint="the venue has one of these">
              <Chips multi options={SPECIAL_KINDS.map(k => [k.key, `${k.icon} ${k.label}`])}
                value={d.specialKinds} onChange={specialKinds => set({ specialKinds })} />
            </Row>
            <div className="adv-chips">
              {ev
                ? <Toggle on={d.specialDuring} onChange={specialDuring => set({ specialDuring })}>🍹 A special on during the event</Toggle>
                : <Toggle on={d.specialNow} onChange={specialNow => set({ specialNow })}>🍹 A special on right now</Toggle>}
            </div>
          </Section>

          <Section title="More" open={open.more} onToggle={() => toggle('more')}
            count={(d.savedVenues ? 1 : 0) + (ev && d.hideGoing ? 1 : 0)}>
            <div className="adv-chips">
              <Toggle on={d.savedVenues} onChange={savedVenues => set({ savedVenues })}>♥ Only venues I've saved</Toggle>
              {ev && <Toggle on={d.hideGoing} onChange={hideGoing => set({ hideGoing })}>Hide events I'm going to</Toggle>}
            </div>
          </Section>
        </div>

        <footer className="adv-footer">
          <button type="button" className="adv-apply" onClick={apply}>
            {count === 0 ? `No ${noun} match — show anyway` : `Show ${count} ${noun}`}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
