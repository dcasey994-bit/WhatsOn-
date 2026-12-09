import { useMemo, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase.js'
import { getUser } from './authStore.js'

// "Hide this venue" — the app's block. A hidden venue's events and listing
// disappear from the map, Browse and Saved for that person, on every device
// they sign in on (hidden_venues table, migration 021). Needs an account, like
// reporting: the list belongs to the person, not the phone.

let hidden = new Set()
let listeners = []
function notify() { listeners.forEach(fn => fn()) }

export function subscribeHidden(fn) {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

export function getHiddenVenueIds() { return hidden }
export function isVenueHidden(id) { return id != null && hidden.has(String(id)) }

// Called on every sign-in / sign-out (App.jsx).
export async function loadHiddenVenues() {
  const user = getUser()
  if (!user) {
    if (hidden.size) { hidden = new Set(); notify() }
    return
  }
  const { data, error } = await supabase.from('hidden_venues').select('venue_id')
  if (error) return
  hidden = new Set(data.map(r => String(r.venue_id)))
  notify()
}

export async function hideVenue(id) {
  id = String(id)
  const { error } = await supabase.from('hidden_venues').insert({ venue_id: id })
  // 23505: already hidden (another device) — that is the state we wanted.
  if (error && error.code !== '23505') throw new Error("Couldn't hide that venue. Please try again.")
  hidden = new Set(hidden).add(id)
  notify()
}

export async function unhideVenue(id) {
  id = String(id)
  const user = getUser()
  const { error } = await supabase.from('hidden_venues').delete().match({ user_id: user?.id, venue_id: id })
  if (error) throw new Error("Couldn't show that venue again. Please try again.")
  const next = new Set(hidden)
  next.delete(id)
  hidden = next
  notify()
}

// The hidden list, with the names, for Account settings.
export async function fetchHiddenVenueList() {
  const { data, error } = await supabase
    .from('hidden_venues')
    .select('venue_id, created_at, venues(name, address)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map(r => ({ id: r.venue_id, name: r.venues?.name || 'A venue', address: r.venues?.address || '' }))
}

export function useHiddenVenueIds() {
  return useSyncExternalStore(subscribeHidden, getHiddenVenueIds)
}

export function useIsVenueHidden(id) {
  const ids = useHiddenVenueIds()
  return id != null && ids.has(String(id))
}

// Drop hidden venues' events (`key` = 'venueId') or the venues themselves ('id').
export function useWithoutHidden(list, key = 'venueId') {
  const ids = useHiddenVenueIds()
  return useMemo(
    () => (ids.size && list ? list.filter(x => !ids.has(String(x[key]))) : list),
    [list, ids, key],
  )
}
