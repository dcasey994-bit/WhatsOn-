// Food & Drink Specials (migration 024): happy hours, set menus, tasting
// clubs… kept on the venue, not on the events map. Each one runs every week
// on some days, or on one date. Times are London local; an end at or before
// the start runs past midnight. Any member of the venue can manage them.
import { useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase.js'
import { todayKey } from './dateFilter.js'
import { DAYS, DAY_SHORT, dayKeyOf, statusNow, openAt } from './openingHours.js'

export const SPECIAL_KINDS = [
  { key: 'happy_hour',        label: 'Happy hour',        icon: '🍹', words: ['happy hour', 'cocktail', 'drinks'] },
  { key: 'two_for_one',       label: '2-for-1',           icon: '✌️', words: ['2 for 1', 'two for one', 'bogof', 'deal'] },
  { key: 'set_menu',          label: 'Set menu',          icon: '🍽', words: ['set menu', 'dinner', 'menu'] },
  { key: 'bottomless_brunch', label: 'Bottomless brunch', icon: '🥂', words: ['brunch', 'bottomless', 'prosecco'] },
  { key: 'tasting_club',      label: 'Tasting club',      icon: '🍷', words: ['tasting', 'wine', 'whisky', 'beer tasting'] },
  { key: 'sunday_roast',      label: 'Sunday roast',      icon: '🍖', words: ['roast', 'sunday lunch'] },
  { key: 'kids_eat_free',     label: 'Kids eat free',     icon: '🧒', words: ['kids', 'children', 'family'] },
]
const KIND_BY_KEY = Object.fromEntries(SPECIAL_KINDS.map(k => [k.key, k]))
export const kindInfo = key => KIND_BY_KEY[key] || { key, label: 'Special', icon: '🍴', words: [] }

const hm = t => (t || '').slice(0, 5)

// The special as an opening-times week, so the same "open now / at this time"
// logic as the venue's hours applies (overnight included).
function weekOf(s) {
  const slot = { open: hm(s.start_time), close: hm(s.end_time) }
  if (s.repeats === 'once') return { [dayKeyOf(s.on_date)]: slot }
  return Object.fromEntries((s.days || []).map(d => [d, slot]))
}

// Still to come (or every week)?
export function isCurrent(s, today = todayKey()) {
  return s.repeats !== 'once' || s.on_date >= today
}

// On right now: { open: true, until: '19:00' } or null.
export function specialNow(s, now = new Date()) {
  if (s.repeats === 'once' && s.on_date !== todayKey()) return null
  const st = statusNow(weekOf(s), now)
  return st?.open ? st : null
}

// On when an event starts?
export function specialDuring(s, dateKey, time) {
  if (!dateKey || !time) return false
  if (s.repeats === 'once' && s.on_date !== dateKey) return false
  return Boolean(openAt(weekOf(s), dayKeyOf(dateKey), time))
}

// "Mon – Fri", "Mon, Wed, Fri", "Every day"
function daysText(days) {
  const set = new Set(days)
  if (set.size === 7) return 'Every day'
  const runs = []
  for (const d of DAYS) {
    if (!set.has(d)) continue
    const last = runs[runs.length - 1]
    if (last && DAYS.indexOf(last.to) === DAYS.indexOf(d) - 1) last.to = d
    else runs.push({ from: d, to: d })
  }
  return runs.map(r => r.from === r.to ? DAY_SHORT[r.from]
    : DAYS.indexOf(r.to) - DAYS.indexOf(r.from) === 1 ? `${DAY_SHORT[r.from]}, ${DAY_SHORT[r.to]}`
    : `${DAY_SHORT[r.from]} – ${DAY_SHORT[r.to]}`).join(', ')
}

// "Mon – Fri · 17:00 – 19:00" or "Sat 14 Feb · 19:00 – 22:00"
export function formatWhen(s) {
  const times = `${hm(s.start_time)} – ${hm(s.end_time)}`
  if (s.repeats === 'once') {
    const d = new Date(`${s.on_date}T00:00:00`)
    return `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${times}`
  }
  return `${daysText(s.days || [])} · ${times}`
}

// Weekly ones first, then dated ones by date.
export function sortSpecials(list) {
  return [...list].sort((a, b) =>
    (a.repeats === 'once') - (b.repeats === 'once') ||
    String(a.on_date || '').localeCompare(String(b.on_date || '')) ||
    hm(a.start_time).localeCompare(hm(b.start_time)))
}

// The one to mention on a card: the special on now, else none.
export function onNowFor(list, now = new Date()) {
  for (const s of list || []) {
    const st = specialNow(s, now)
    if (st) return { special: s, until: st.until }
  }
  return null
}

export function duringFor(list, dateKey, time) {
  return (list || []).find(s => specialDuring(s, dateKey, time)) || null
}

// What the search box should match for a venue's specials.
export function specialsSearchText(list) {
  return (list || []).flatMap(s => [s.name, kindInfo(s.kind).label, ...kindInfo(s.kind).words]).join(' ').toLowerCase()
}

// ── Every live venue's specials, for cards, search and filters ─────────────

let byVenue = new Map()
const listeners = new Set()
const emit = () => listeners.forEach(fn => fn())

export async function loadAllSpecials() {
  const { data, error } = await supabase.from('venue_specials').select('*')
  if (error) return
  const today = todayKey()
  const next = new Map()
  for (const s of sortSpecials((data || []).filter(s => isCurrent(s, today)))) {
    const k = String(s.venue_id)
    if (!next.has(k)) next.set(k, [])
    next.get(k).push(s)
  }
  byVenue = next
  emit()
}

export function useSpecialsByVenue() {
  return useSyncExternalStore(
    fn => { listeners.add(fn); return () => listeners.delete(fn) },
    () => byVenue,
  )
}

export function useVenueSpecials(venueId) {
  const map = useSpecialsByVenue()
  return map.get(String(venueId)) || EMPTY
}
const EMPTY = []

// ── Managing a venue's specials ────────────────────────────────────────────

export async function fetchVenueSpecials(venueId) {
  const { data, error } = await supabase.from('venue_specials').select('*').eq('venue_id', venueId)
  if (error) throw error
  return sortSpecials((data || []).filter(s => isCurrent(s)))
}

export async function saveSpecial(venueId, fields, id = null) {
  const q = id
    ? supabase.from('venue_specials').update(fields).eq('id', id)
    : supabase.from('venue_specials').insert({ ...fields, venue_id: venueId })
  const { data, error } = await q.select().single()
  if (error) throw error
  loadAllSpecials()
  return data
}

export async function deleteSpecial(id) {
  const { error } = await supabase.from('venue_specials').delete().eq('id', id)
  if (error) throw error
  loadAllSpecials()
}
