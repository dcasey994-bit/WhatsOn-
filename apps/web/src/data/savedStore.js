import { supabase } from '../lib/supabase.js'
import { getUser } from './authStore.js'
import { bumpGoingCount } from './goingStore.js'
import { track } from '../lib/analytics.js'

const LS_SAVED = 'whatson_saved'
const LS_GOING = 'whatson_going'
const LS_SAVED_VENUES = 'whatson_saved_venues'

let listeners = []
function notify() { listeners.forEach(fn => fn()) }

function localGet(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')) } catch { return new Set() }
}
function localSet(key, set) {
  localStorage.setItem(key, JSON.stringify([...set]))
}

// ── Saved ──────────────────────────────────────────────────────────────────
// IDs are always stored as strings so mock (int) and DB (uuid) events match.

export function isSaved(id) { return localGet(LS_SAVED).has(String(id)) }
export function getSavedIds() { return localGet(LS_SAVED) }

export async function toggleSaved(id) {
  id = String(id)
  const set = localGet(LS_SAVED)
  const user = getUser()
  if (set.has(id)) {
    set.delete(id)
    if (user) await supabase.from('saved_events').delete().match({ user_id: user.id, event_id: id })
  } else {
    set.add(id)
    track('event_saved', { event_id: id })
    if (user) await supabase.from('saved_events').upsert(
      { user_id: user.id, event_id: id },
      { onConflict: 'user_id,event_id' }
    )
  }
  localSet(LS_SAVED, set)
  notify()
}

export async function loadSavedFromDB() {
  const user = getUser()
  if (!user) return
  const { data } = await supabase.from('saved_events').select('event_id').eq('user_id', user.id)
  if (data) {
    localSet(LS_SAVED, new Set(data.map(r => String(r.event_id))))
    notify()
  }
}

// Drops a batch of saves in one go — used by "Clear past" on the Saved page,
// where removing them one at a time would be a request each and a re-render
// each.
export async function unsaveEvents(ids) {
  const list = [...ids].map(String)
  if (!list.length) return
  const set = localGet(LS_SAVED)
  list.forEach(id => set.delete(id))
  const user = getUser()
  if (user) {
    await supabase.from('saved_events').delete().eq('user_id', user.id).in('event_id', list)
  }
  localSet(LS_SAVED, set)
  notify()
}

// ── Saved venues ───────────────────────────────────────────────────────────
// Same shape as saved events. Kept in a separate set because a venue id and an
// event id are both uuids — one set would let them collide silently.

export function isVenueSaved(id) { return localGet(LS_SAVED_VENUES).has(String(id)) }
export function getSavedVenueIds() { return localGet(LS_SAVED_VENUES) }

export async function toggleSavedVenue(id) {
  id = String(id)
  const set = localGet(LS_SAVED_VENUES)
  const user = getUser()
  if (set.has(id)) {
    set.delete(id)
    if (user) await supabase.from('saved_venues').delete().match({ user_id: user.id, venue_id: id })
  } else {
    set.add(id)
    if (user) await supabase.from('saved_venues').upsert(
      { user_id: user.id, venue_id: id },
      { onConflict: 'user_id,venue_id' }
    )
  }
  localSet(LS_SAVED_VENUES, set)
  notify()
}

export async function loadSavedVenuesFromDB() {
  const user = getUser()
  if (!user) return
  const { data } = await supabase.from('saved_venues').select('venue_id').eq('user_id', user.id)
  if (data) {
    localSet(LS_SAVED_VENUES, new Set(data.map(r => String(r.venue_id))))
    notify()
  }
}

// ── Going ──────────────────────────────────────────────────────────────────

export function isGoing(id) { return localGet(LS_GOING).has(String(id)) }

export async function toggleGoing(id) {
  id = String(id)
  const set = localGet(LS_GOING)
  const user = getUser()
  if (set.has(id)) {
    set.delete(id)
    bumpGoingCount(id, -1)
    if (user) await supabase.from('going_events').delete().match({ user_id: user.id, event_id: id })
  } else {
    set.add(id)
    bumpGoingCount(id, +1)
    track('event_going', { event_id: id })
    if (user) await supabase.from('going_events').upsert(
      { user_id: user.id, event_id: id },
      { onConflict: 'user_id,event_id' }
    )
    // Marking yourself as going also saves the event, so it stays easy to find
    if (!isSaved(id)) await toggleSaved(id)
  }
  localSet(LS_GOING, set)
  notify()
}

// ── Local wipe ─────────────────────────────────────────────────────────────

// Everything this module keeps on the device. Sign-out deliberately leaves it
// alone — saves work signed out too, and wiping them would punish anyone who
// signs out on a shared phone. Account deletion is the case where it must go:
// the rows are gone from the database, so leaving the local copies would show
// a deleted account's saved events to whoever signs in next.
export function clearLocalSaves() {
  localStorage.removeItem(LS_SAVED)
  localStorage.removeItem(LS_GOING)
  localStorage.removeItem(LS_SAVED_VENUES)
  notify()
}

// ── Subscribe ──────────────────────────────────────────────────────────────

export function subscribe(fn) {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}
