// Advanced search: the filters set on the Advanced search screen, shared by
// Discover (map) and Browse (list). Held in memory only — kept while the app
// is open, gone the next time it opens, because filters that quietly stick
// around make people think nothing is on.
//
// Within a section, several choices mean either one (Clapham or Balham);
// different sections must all match. Venue features are the exception: a
// venue must have every feature picked (Beer garden and Dog friendly).
import { useSyncExternalStore } from 'react'
import { todayKey } from './dateFilter.js'
import { resolveVenueType } from './venueTypes.js'
import { areaFromAddress } from '../lib/area.js'
import { distanceKm } from './location.js'
import { dayKeyOf, openAt, opensLate, DAYS, DAY_SHORT } from './openingHours.js'
import { endsNextDay } from './eventTime.js'
import { tagInfo, featureInfo } from './tags.js'
import { getSavedVenueIds, isGoing } from './savedStore.js'
import { kindInfo, onNowFor, duringFor } from './specials.js'

export const EMPTY = Object.freeze({
  dates: null,        // null = the page's day picker | 'today' | 'tomorrow' | 'weekend' | 'week' | 'any' | 'pick'
  from: '', to: '',   // for 'pick'
  weekdays: [],       // ['thu'] — "every Thursday"
  times: [],          // 'day' | 'evening' | 'late'
  tags: [],
  areas: [],
  distance: null,     // km
  price: null,        // 'free' | 5 | 10 | 20
  entry: [],          // 'walkin' | 'tickets'
  offer: false,
  venueTypes: [],
  features: [],
  food: false,        // kitchen open when the event starts
  openLate: false,    // venue open after 23:00 (that day, for an event)
  savedVenues: false,
  hideGoing: false,
  specialKinds: [],     // the venue has a special of one of these kinds
  specialNow: false,    // venues: a special on right now
  specialDuring: false, // events: a special on when the event starts
})

export const DATE_OPTIONS = [
  ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['weekend', 'This weekend'],
  ['week', 'Next 7 days'], ['any', 'Any date'], ['pick', 'Pick dates'],
]
export const TIME_OPTIONS = [['day', 'Daytime'], ['evening', 'Evening'], ['late', 'Late (after 22:00)']]
export const PRICE_OPTIONS = [['free', 'Free only'], [5, 'Up to £5'], [10, 'Up to £10'], [20, 'Up to £20']]
export const ENTRY_OPTIONS = [['walkin', 'Walk-in'], ['tickets', 'Tickets']]
export const DISTANCE_OPTIONS = [[1, '1 km'], [2, '2 km'], [5, '5 km']]

// ── The store ──────────────────────────────────────────────────────────────

let state = EMPTY
let listeners = new Set()
const emit = () => listeners.forEach(fn => fn())

export function getAdvanced() { return state }
export function setAdvanced(next) { state = { ...EMPTY, ...next }; emit() }
export function updateAdvanced(patch) { state = { ...state, ...patch }; emit() }
export function resetAdvanced() { state = EMPTY; emit() }

export function useAdvanced() {
  return useSyncExternalStore(
    fn => { listeners.add(fn); return () => listeners.delete(fn) },
    () => state,
  )
}

// The filters that apply in each view. Venues have no dates, prices or tags.
const EVENT_ONLY = ['dates', 'weekdays', 'times', 'tags', 'price', 'entry', 'offer', 'food', 'hideGoing', 'specialDuring']
const VENUE_ONLY = ['specialNow']

function isSet(s, k) {
  const v = s[k]
  if (k === 'dates') return v !== null && (v !== 'pick' || Boolean(s.from || s.to))
  return Array.isArray(v) ? v.length > 0 : v !== null && v !== false
}

// How many filters are on, for the button: "Advanced (3)".
export function activeCount(s, mode = 'events') {
  return Object.keys(EMPTY)
    .filter(k => k !== 'from' && k !== 'to')
    .filter(k => mode === 'events' ? !VENUE_ONLY.includes(k) : !EVENT_ONLY.includes(k))
    .reduce((n, k) => n + (isSet(s, k) ? (Array.isArray(s[k]) ? s[k].length : 1) : 0), 0)
}

// True when Advanced search picks the dates, so the page's day picker steps aside.
export function ownsDates(s) {
  return isSet(s, 'dates') || s.weekdays.length > 0
}

// ── Matching ───────────────────────────────────────────────────────────────

function addDays(key, n) {
  const d = new Date(`${key}T00:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function inDates(dateKey, s) {
  const today = todayKey()
  switch (s.dates) {
    case 'today': return dateKey === today
    case 'tomorrow': return dateKey === addDays(today, 1)
    case 'week': return dateKey >= today && dateKey <= addDays(today, 6)
    case 'weekend': {
      // Friday to Sunday of this week (today onwards).
      const dow = (new Date(`${today}T00:00:00`).getDay() + 6) % 7  // mon=0
      const sunday = addDays(today, 6 - dow)
      const friday = addDays(sunday, -2)
      return dateKey >= (friday > today ? friday : today) && dateKey <= sunday
    }
    case 'pick': return (!s.from || dateKey >= s.from) && (!s.to || dateKey <= s.to)
    default: return true
  }
}

const mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function timeBand(event) {
  const bands = new Set()
  if (!event.time) return bands
  const start = mins(event.time)
  if (start < 17 * 60) bands.add('day')
  else if (start < 22 * 60) bands.add('evening')
  if (start >= 22 * 60 || (event.endTime && (endsNextDay(event.time, event.endTime) || mins(event.endTime) >= 23 * 60 + 30))) {
    bands.add('late')
  }
  return bands
}

function near(lat, lng, s, coords) {
  if (!s.distance || !coords || lat == null) return true
  return distanceKm(coords.lat, coords.lng, lat, lng) <= s.distance
}

// What the filters say about the venue, shared by events and venues.
function venueMatches({ type, features, address, lat, lng, venueId }, s, coords, specials) {
  if (s.specialKinds.length) {
    const list = specials?.get(String(venueId)) || []
    if (!list.some(sp => s.specialKinds.includes(sp.kind))) return false
  }
  if (s.venueTypes.length && !s.venueTypes.includes(resolveVenueType(type))) return false
  if (s.features.length && !s.features.every(f => (features || []).includes(f))) return false
  if (s.areas.length && !s.areas.includes(areaFromAddress(address))) return false
  if (!near(lat, lng, s, coords)) return false
  if (s.savedVenues && !getSavedVenueIds().has(String(venueId))) return false
  return true
}

// `day` is the page's day picker, used when Advanced search sets no dates.
export function matchEvent(e, s, { coords, day, specials } = {}) {
  const dateKey = e.dateKey || todayKey()
  if (ownsDates(s)) {
    if (!inDates(dateKey, s)) return false
    if (s.weekdays.length && !s.weekdays.includes(dayKeyOf(dateKey))) return false
  } else if (day && day !== 'all' && dateKey !== day) {
    return false
  }
  if (s.times.length) {
    const bands = timeBand(e)
    if (!s.times.some(t => bands.has(t))) return false
  }
  if (s.tags.length && !s.tags.some(t => (e.tags || []).includes(t))) return false
  if (s.price === 'free' && e.price !== 0) return false
  if (typeof s.price === 'number' && e.price > s.price) return false
  if (s.entry.length && !s.entry.includes(e.ticket_url ? 'tickets' : 'walkin')) return false
  if (s.offer && !e.specialOffer) return false
  if (s.food && !openAt(e.kitchenHours, dayKeyOf(dateKey), e.time)) return false
  if (s.openLate && !opensLate(e.venueHours, dayKeyOf(dateKey))) return false
  if (s.hideGoing && isGoing(e.id)) return false
  if (s.specialDuring && !duringFor(specials?.get(String(e.venueId)), dateKey, e.time)) return false
  return venueMatches({
    type: e.venueType, features: e.features, address: e.address,
    lat: e.lat, lng: e.lng, venueId: e.venueId,
  }, s, coords, specials)
}

export function matchVenue(v, s, { coords, specials } = {}) {
  if (s.openLate && !opensLate(v.hours)) return false
  if (s.specialNow && !onNowFor(specials?.get(String(v.id)))) return false
  return venueMatches({
    type: v.type, features: v.features, address: v.address,
    lat: v.lat, lng: v.lng, venueId: v.id,
  }, s, coords, specials)
}

// ── The line under the button: what's on, each with its own ✕ ─────────────

const label = (options, v) => options.find(([k]) => k === v)?.[1]
const without = (list, x) => list.filter(y => y !== x)

function shortDate(key) {
  return new Date(`${key}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// [{ id, text, clear: patch }]
export function summary(s, mode = 'events') {
  const out = []
  const ev = mode === 'events'
  if (ev && isSet(s, 'dates')) {
    const text = s.dates === 'pick'
      ? [s.from && shortDate(s.from), s.to && shortDate(s.to)].filter(Boolean).join(' – ')
      : label(DATE_OPTIONS, s.dates)
    out.push({ id: 'dates', text, clear: { dates: null, from: '', to: '' } })
  }
  if (ev) for (const d of s.weekdays) out.push({ id: `wd-${d}`, text: `${DAY_SHORT[d]}s`, clear: { weekdays: without(s.weekdays, d) } })
  if (ev) for (const t of s.times) out.push({ id: `t-${t}`, text: label(TIME_OPTIONS, t), clear: { times: without(s.times, t) } })
  if (ev) for (const t of s.tags) out.push({ id: `tag-${t}`, text: tagInfo(t)?.label || t, clear: { tags: without(s.tags, t) } })
  for (const a of s.areas) out.push({ id: `a-${a}`, text: a, clear: { areas: without(s.areas, a) } })
  if (s.distance) out.push({ id: 'dist', text: `Within ${s.distance} km`, clear: { distance: null } })
  if (ev && s.price !== null) out.push({ id: 'price', text: label(PRICE_OPTIONS, s.price), clear: { price: null } })
  if (ev) for (const x of s.entry) out.push({ id: `e-${x}`, text: label(ENTRY_OPTIONS, x), clear: { entry: without(s.entry, x) } })
  if (ev && s.offer) out.push({ id: 'offer', text: 'Special offer', clear: { offer: false } })
  for (const t of s.venueTypes) out.push({ id: `vt-${t}`, text: t, clear: { venueTypes: without(s.venueTypes, t) } })
  for (const f of s.features) out.push({ id: `f-${f}`, text: featureInfo(f)?.label || f, clear: { features: without(s.features, f) } })
  if (ev && s.food) out.push({ id: 'food', text: 'Kitchen open', clear: { food: false } })
  if (s.openLate) out.push({ id: 'late', text: 'Open late', clear: { openLate: false } })
  for (const k of s.specialKinds) out.push({ id: `sk-${k}`, text: kindInfo(k).label, clear: { specialKinds: without(s.specialKinds, k) } })
  if (ev && s.specialDuring) out.push({ id: 'spd', text: 'Special during the event', clear: { specialDuring: false } })
  if (!ev && s.specialNow) out.push({ id: 'spn', text: 'Special on now', clear: { specialNow: false } })
  if (s.savedVenues) out.push({ id: 'saved', text: 'My saved venues', clear: { savedVenues: false } })
  if (ev && s.hideGoing) out.push({ id: 'going', text: 'Not going yet', clear: { hideGoing: false } })
  return out
}

export { DAYS, DAY_SHORT }
