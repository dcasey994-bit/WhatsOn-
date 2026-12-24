import { track, markOwnVenue, markDemo } from '../lib/analytics.js'
import { supabase } from '../lib/supabase.js'
import { getUser } from './authStore.js'
import { isNative } from '../lib/platform.js'
import { shrinkImage } from '../lib/shrinkImage.js'

// Roughly Wandsworth to Streatham, west to east and river to Tooting Broadway,
// as left,top,right,bottom. Used to bias results rather than restrict them:
// with `bounded=1` Nominatim discards everything outside the box, which would
// reject a venue a street beyond it and quietly break the day the area grows.
const SEARCH_BIAS_VIEWBOX = '-0.24,51.50,-0.06,51.38'

// Geocode a UK address using Nominatim (OpenStreetMap) — no API key needed.
//
// Returns several candidates rather than one. Taking the top hit meant a wrong
// but plausible match was accepted in silence, and the venue had nothing to
// check it against but a line of text.
//
// No User-Agent header: browsers refuse to set one, so the header this used to
// send was dropped before the request left. Nominatim sees the Referer, which
// identifies the app well enough at one lookup per button press.
export async function geocodeCandidates(address) {
  const url = `https://nominatim.openstreetmap.org/search?` +
    new URLSearchParams({
      q: address,
      format: 'json',
      limit: '5',
      countrycodes: 'gb',
      viewbox: SEARCH_BIAS_VIEWBOX,
    })
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } })
  if (!res.ok) throw new Error('Geocoding request failed')
  const data = await res.json()

  // Nominatim can return the same point under two names (the pub and its
  // building, say), which reads as a choice that isn't one.
  const seen = new Set()
  return data.reduce((out, row) => {
    const lat = Number(row.lat), lng = Number(row.lon)
    const key = `${lat.toFixed(5)},${lng.toFixed(5)}`
    if (!seen.has(key)) { seen.add(key); out.push({ lat, lng, display: row.display_name }) }
    return out
  }, [])
}

// Ensures a bare "example.com" is stored as a valid absolute URL
export function normalizeWebsite(url) {
  const trimmed = (url || '').trim()
  if (!trimmed) return null
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

// Events with the venue fields the app shows and filters on: its photo and
// times (map card), type and features (Advanced search).
export const EVENT_SELECT = '*, venues(name, address, lat, lng, cover_image_url, cover_shape, hours, kitchen_hours, type, features, is_demo)'

// Convert a DB event row (with joined venue) to the shape the UI expects
export function dbEventToLocal(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    venue: row.venues?.name || '',
    venueId: row.venue_id,
    address: row.venues?.address || '',
    lat: row.venues?.lat ?? 51.4435,
    lng: row.venues?.lng ?? -0.1527,
    time: row.time?.slice(0, 5) || '',
    endTime: row.end_time?.slice(0, 5) || null,
    date: formatDate(row.date),
    dateKey: row.date,
    startsAt: `${row.date}T${row.time || '00:00'}`,
    price: Number(row.price) || 0,
    distance: null,
    description: row.description || '',
    lineup: [],
    likes: 0,
    views: 0,
    saves: 0,
    capacity: row.capacity || null,
    ticketsLeft: null,
    ticket_url: row.ticket_url || null,
    artist_bio: '',
    image: row.image_url || null,
    imageShape: row.image_shape || 'landscape',
    // The venue's photo and times, for the map card when the event has none.
    venueCover: row.venues?.cover_image_url || null,
    venueCoverShape: row.venues?.cover_shape || 'landscape',
    venueHours: row.venues?.hours || null,
    kitchenHours: row.venues?.kitchen_hours || null,
    specialOffer: row.special_offer || null,
    venueType: row.venues?.type || null,
    // What kind of event (covers band, drag…), and the venue's features —
    // the event's own list if the venue set one for it, else the venue's.
    tags: row.tags || [],
    features: row.features ?? row.venues?.features ?? [],
    isDemo: Boolean(row.venues?.is_demo),
    fromDB: true,
  }
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const today = new Date()
  const d = new Date(dateStr + 'T00:00:00')
  const diff = Math.round((d - new Date(today.toDateString())) / 86400000)
  if (diff === 0) return 'Tonight'
  if (diff === 1) return 'Tomorrow'
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

// ── Public event fetching ─────────────────────────────────────────────────

export async function fetchUpcomingEvents() {
  const today = new Date().toISOString().split('T')[0]
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .gte('date', today)
    .order('date', { ascending: true })
    .order('time', { ascending: true })
  if (error) throw error
  return (data || []).map(dbEventToLocal)
}

// A single event by id, in the UI shape (used by the detail page as a fallback
// when the event isn't in the live map context — e.g. past events)
export async function fetchEventById(eventId) {
  const { data } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('id', eventId)
    .maybeSingle()
  return data ? dbEventToLocal(data) : null
}

// Saved events are looked up by id rather than filtered out of the upcoming
// list, because a saved event that has already happened still belongs on the
// Saved page — filtering the upcoming list made it vanish the morning after.
//
// Ids written before events lived in the database were plain integers, and
// asking Postgres to compare one against a uuid column is an error rather than
// a miss, so anything that is not a uuid is dropped here.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function fetchEventsByIds(ids) {
  const usable = [...ids].map(String).filter(id => UUID.test(id))
  if (!usable.length) return []
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .in('id', usable)
    .order('date', { ascending: true })
    .order('time', { ascending: true })
  if (error) throw error
  return (data || []).map(dbEventToLocal)
}

// All events across the current user's venues, chronological. period: 'upcoming' | 'past'
export async function fetchMyVenueEvents(period) {
  const venues = await fetchMyVenues()
  const ids = venues.map(v => v.id)
  if (!ids.length) return []
  const today = new Date().toISOString().split('T')[0]
  let q = supabase
    .from('events')
    .select(EVENT_SELECT)
    .in('venue_id', ids)
  if (period === 'past') {
    q = q.lt('date', today).order('date', { ascending: false }).order('time', { ascending: false })
  } else {
    q = q.gte('date', today).order('date', { ascending: true }).order('time', { ascending: true })
  }
  const { data, error } = await q
  if (error) throw error
  return (data || []).map(dbEventToLocal)
}

// ── Public venue profiles ──────────────────────────────────────────────────

export async function fetchVenueById(venueId) {
  const user = getUser()
  const [venueRes, memberRes] = await Promise.all([
    supabase.from('venues').select('*').eq('id', venueId).maybeSingle(),
    user
      ? supabase.from('venue_members').select('role').eq('venue_id', venueId).eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  if (!venueRes.data) return null
  if (memberRes.data) markOwnVenue(venueId)
  return { ...venueRes.data, memberRole: memberRes.data?.role || null }
}

// All venues that are currently visible (active or still in free trial) — for the venues map
export async function fetchAllVenues() {
  const { data, error } = await supabase
    .from('venues')
    .select('*')
  if (error) throw error
  return (data || []).filter(isVenueLive)
}

// Upcoming events for one venue, in the UI shape (used by the public profile page)
export async function fetchPublicVenueEvents(venueId) {
  const today = new Date().toISOString().split('T')[0]
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_SELECT)
    .eq('venue_id', venueId)
    .gte('date', today)
    .order('date', { ascending: true })
    .order('time', { ascending: true })
  if (error) throw error
  return (data || []).map(dbEventToLocal)
}

// ── Venue management ──────────────────────────────────────────────────────

// All venues the current user is a member of (any role), with memberRole attached
export async function fetchMyVenues() {
  const user = getUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('venue_members')
    .select('role, venues(*)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
  if (error) throw error
  // The embed is null when the venue row can't be read — deleted, or hidden by
  // RLS. Without this guard those become objects with no venue fields, which
  // getSubscriptionState() reports as 'archived', rendering blank ghost cards.
  const mine = (data || [])
    .filter(row => row.venues)
    .map(row => ({ ...row.venues, memberRole: row.role }))
  mine.forEach(v => { markOwnVenue(v.id); if (v.is_demo) markDemo() })
  return mine
}

export async function registerVenue(fields) {
  const user = getUser()
  if (!user) throw new Error('Not logged in')
  // The database sets the trial and makes the creator an admin (migration
  // 014). Neither can be done from here: billing columns ignore writes from
  // the app, and adding the first admin is refused by RLS.
  const { data: venue, error } = await supabase
    .from('venues')
    .insert({ ...fields, user_id: user.id })
    .select()
    .single()
  if (error) throw error
  // Before it is marked as their own, which would stop it being counted.
  if (!venue.is_demo) track('venue_registered', { venue_type: venue.type })
  return venue
}

// Update a venue's own details (admins only — enforced by RLS)
export async function updateVenue(venueId, fields) {
  const { data, error } = await supabase
    .from('venues')
    .update(fields)
    .eq('id', venueId)
    .select()
    .single()
  if (error) throw error
  return data
}

// Returns 'pending' | 'active' | 'trialing' | 'archived'.
//   pending  — saved but not live: no card added yet (migration 017)
//   trialing — live on the free year, which Stripe runs (or a demo venue)
//   active   — paying
//   archived — subscription ended; off the map
export function getSubscriptionState(venue) {
  if (!venue) return 'archived'
  if (venue.subscription_status === 'free') return 'free'
  if (venue.subscription_status === 'pending') return 'pending'
  if (venue.subscription_status === 'active') return 'active'
  if (venue.subscription_status === 'trialing' && venue.trial_ends_at) {
    return new Date(venue.trial_ends_at) > new Date() ? 'trialing' : 'archived'
  }
  return 'archived'
}

// Payments are switched off during launch: venues are free, and nothing about
// billing is shown. The Stripe flow (VenueBillingCard, venue-checkout) stays
// in place for when VITE_PAYMENTS_ENABLED is set to 'true'.
export const PAYMENTS_ENABLED = import.meta.env.VITE_PAYMENTS_ENABLED === 'true'

// WhatsOn? staff check every venue before it goes on the map (migration 018).
// 'pending' | 'approved' | 'rejected'
export function getReviewState(venue) {
  return venue?.review_status || 'approved'
}

// Visible to customers on the map and in lists: approved, and either free,
// paying, or within a trial.
export function isVenueLive(venue) {
  if (getReviewState(venue) !== 'approved') return false
  const s = getSubscriptionState(venue)
  return s === 'free' || s === 'active' || s === 'trialing'
}

// The free year is run by Stripe: it took a card and will start charging
// on its own. A demo venue's "trial" is just a date in our database.
export function onStripeTrial(venue) {
  return getSubscriptionState(venue) === 'trialing' && Boolean(venue?.stripe_subscription_id)
}

export function trialDaysLeft(venue) {
  if (!venue?.trial_ends_at) return 0
  const diff = new Date(venue.trial_ends_at) - new Date()
  return Math.max(0, Math.ceil(diff / 86400000))
}

// "Trial · 340d" is a number nobody reads. Past a couple of months the useful
// fact is that there is plenty of time left, not the exact day count — so it
// only counts days once the end is near enough to act on.
export function trialLabel(venue) {
  const days = trialDaysLeft(venue)
  if (days > TRIAL_WARNING_DAYS) return `${Math.round(days / 30)}mo`
  return `${days}d`
}

// A venue still billed through Stripe (from before payments were switched
// off, e.g. The Crown). Its billing card must stay reachable so the admin can
// cancel: deleting the venue is refused while this is true, and the message
// sends them to Manage subscription.
export function hasLiveStripeSubscription(venue) {
  const s = getSubscriptionState(venue)
  return Boolean(venue?.stripe_subscription_id) && (s === 'active' || s === 'trialing')
}

// How close a trial has to be to expiring before it is worth flagging. With a
// twelve-month trial, treating "not subscribed" as something needing attention
// would light the warning for every venue for a year — and a light that is
// always on is one people stop seeing.
export const TRIAL_WARNING_DAYS = 30

// Something the admin can actually do: the venue is archived and hidden from
// the map, or its trial is close enough that subscribing is now a decision
// rather than a distant one. Events managers cannot touch billing, so nothing
// here is their problem.
//
// A venue on Stripe's free year needs nothing: Stripe emails before the first
// charge and rolls straight on. A pending one is not on the map yet.
export function venueNeedsAttention(venue) {
  if (!venue || (venue.memberRole && venue.memberRole !== 'admin')) return false
  if (getReviewState(venue) !== 'approved') return true
  if (!PAYMENTS_ENABLED) return false
  const state = getSubscriptionState(venue)
  if (state === 'archived' || state === 'pending') return true
  if (onStripeTrial(venue)) return false
  return state === 'trialing' && trialDaysLeft(venue) <= TRIAL_WARNING_DAYS
}

// Start (or restart) a venue's subscription on Stripe Checkout: a new venue
// gets its 12 months free there, an archived one comes back without a second
// free year. Navigates away to Stripe on success; throws a readable message.
//
// Web only. Both stores require a subscription that unlocks in-app
// functionality to go through their own billing, and Stripe Checkout opened in
// the app's WebView is exactly what that rule prohibits — Apple's 3.1.1 is
// enforced hardest and would reject outright. In the apps a new venue is
// emailed the link instead (emailVenueSetupLink); this guard stops a future
// caller reintroducing the problem by accident.
export async function startVenueActivation(venue) {
  if (isNative() || !venue) return
  const { url } = await callVenueFunction('venue-checkout', venue)
  if (!url) throw new Error('Could not open Stripe. Please try again.')
  window.location.href = url
}

// Email the venue's admin the link to finish setting up on the website. What
// the apps do instead of opening Stripe. Resolves to the address it went to.
export async function emailVenueSetupLink(venue) {
  const { sentTo } = await callVenueFunction('venue-setup-email', venue)
  return sentTo
}

// Tell WhatsOn? staff a venue is waiting for review. Best effort: the venue is
// in the queue either way, the email just saves staff checking.
export async function notifyVenueSubmitted(venue) {
  await callVenueFunction('venue-submitted', venue).catch(() => {})
}

// After a rejection: send the (now fixed) venue back to staff.
export async function resubmitVenue(venue) {
  const { error } = await supabase.rpc('venue_resubmit', { vid: venue.id })
  if (error) throw error
  await notifyVenueSubmitted(venue)
}

async function callVenueFunction(name, venue) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  // The apps are served from the device, not whatsonapp.uk, so the function
  // has to be addressed by the site's full URL there.
  const base = isNative() ? (import.meta.env.VITE_SITE_URL || 'https://whatsonapp.uk') : ''
  const res = await fetch(`${base}/.netlify/functions/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ venueId: venue.id }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Something went wrong (${res.status}). Please try again.`)
  return body
}

// Open Stripe's billing portal for a venue, where a subscription can be
// cancelled, a card updated and invoices downloaded.
//
// Web only, for the same reason as startCheckout: sending someone from a native
// app to a page that manages a paid subscription is what Apple's 3.1.1 and
// Play's billing policy prohibit. Cancellation is not left without a route on
// native — the card says where to go, and the venue can cancel at whatsonapp.uk
// in a browser.
//
// Throws with a readable message; the caller shows it.
export async function openBillingPortal(venue) {
  if (isNative() || !venue) return

  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')

  const res = await fetch('/.netlify/functions/stripe-portal', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ venueId: venue.id }),
  })

  // A 404 returns Netlify's HTML, not JSON, so `body` ends up empty and the
  // message would be the same generic line as a real server error — which is
  // how a function that failed to deploy came to look identical to a Stripe
  // misconfiguration. The status is included so the two can be told apart.
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.url) {
    throw new Error(body.error
      ? `${body.error} (${res.status})`
      : `Could not open the billing portal — the server returned ${res.status}.`)
  }
  window.location.href = body.url
}

// Delete a venue with its events, team and saves (delete_venue(), migration
// 016). Admins only. Refused while a Stripe subscription is live, because
// deleting the venue would not stop the billing.
export async function deleteVenue(venueId) {
  const { error } = await supabase.rpc('delete_venue', { vid: venueId })
  if (!error) return
  if (error.code === 'P0003') {
    throw new Error('This venue still has an active subscription. Cancel it first under Manage subscription at whatsonapp.uk, then delete the venue.')
  }
  if (error.code === '42501') throw new Error('Only a venue admin can delete it.')
  if (error.code === 'P0002') throw new Error('This venue has already been deleted.')
  throw error
}

// ── Venue member management ───────────────────────────────────────────────

// Returns [{user_id, email, role, created_at}] for a venue (admin only)
export async function fetchVenueMembers(venueId) {
  const { data, error } = await supabase.rpc('get_venue_members', { vid: venueId })
  if (error) throw error
  return data || []
}

// Add a member by email address (person must already have a WhatsOn account).
// The lookup runs in the database: other people's emails are not readable
// from the app.
export async function addVenueMember(venueId, email, role) {
  const { error } = await supabase.rpc('add_venue_member', {
    vid: venueId, member_email: email, member_role: role,
  })
  if (!error) return
  if (error.code === 'P0002') throw new Error('No account found with that email. They need to sign in to WhatsOn first.')
  if (error.code === '23505') throw new Error('This person already has access to this venue.')
  if (error.code === '42501') throw new Error('Only venue admins can add people.')
  throw error
}

export async function removeVenueMember(venueId, userId) {
  const { error } = await supabase
    .from('venue_members')
    .delete()
    .eq('venue_id', venueId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function updateMemberRole(venueId, userId, role) {
  const { error } = await supabase
    .from('venue_members')
    .update({ role })
    .eq('venue_id', venueId)
    .eq('user_id', userId)
  if (error) throw error
}

// ── Venue event management ────────────────────────────────────────────────

export async function fetchVenueEvents(venueId) {
  const today = new Date().toISOString().split('T')[0]
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('venue_id', venueId)
    .gte('date', today)
    .order('date', { ascending: true })
    .order('time', { ascending: true })
  if (error) throw error
  return data || []
}

export async function fetchPastVenueEvents(venueId) {
  const today = new Date().toISOString().split('T')[0]
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('venue_id', venueId)
    .lt('date', today)
    .order('date', { ascending: false })
    .order('time', { ascending: false })
  if (error) throw error
  return data || []
}

export async function createEvent(venueId, fields) {
  const { data, error } = await supabase
    .from('events')
    .insert({ ...fields, venue_id: venueId })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateEvent(eventId, fields) {
  const { data, error } = await supabase
    .from('events')
    .update(fields)
    .eq('id', eventId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteEvent(eventId) {
  const { error } = await supabase.from('events').delete().eq('id', eventId)
  if (error) throw error
}

// ── Event images (Supabase Storage) ─────────────────────────────────────────

// Upload a file to the public `event-images` bucket and return its public URL.
// Phone photos are shrunk and converted to JPEG first (see shrinkImage).
export async function uploadEventImage(original) {
  const user = getUser()
  if (!user) throw new Error('Not logged in')
  const file = await shrinkImage(original)
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const path = `${user.id}/${Date.now()}.${ext}`
  const { error } = await supabase.storage
    .from('event-images')
    .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type || undefined })
  if (error) throw error
  const { data } = supabase.storage.from('event-images').getPublicUrl(path)
  return data.publicUrl
}

// ── Repeating events ───────────────────────────────────────────────────────

// randomUUID needs a secure context, which a phone testing the dev server over
// the LAN is not.
function newUuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Post one event per date, tied together by a series id so the rest of the
// run can be edited or deleted in one go later.
export async function createEventSeries(venueId, fields, dates) {
  const seriesId = newUuid()
  const rows = dates.map(date => ({ ...fields, date, venue_id: venueId, series_id: seriesId }))
  const { data, error } = await supabase.from('events').insert(rows).select()
  if (error) throw error
  return data || []
}

// Apply the same change to this date and every later one in its series. The
// date itself is left alone — each row keeps its own.
export async function updateEventSeriesFrom(seriesId, fromDate, fields) {
  const rest = { ...fields }
  delete rest.date
  const { data, error } = await supabase
    .from('events')
    .update(rest)
    .eq('series_id', seriesId)
    .gte('date', fromDate)
    .select()
  if (error) throw error
  return data || []
}

export async function deleteEventSeriesFrom(seriesId, fromDate) {
  const { error } = await supabase
    .from('events')
    .delete()
    .eq('series_id', seriesId)
    .gte('date', fromDate)
  if (error) throw error
}

// ── Numbers for venues ──────────────────────────────────────────────────────

// { [eventId]: { views, saves, going } } for every event at the venue.
// Members only; the database refuses anyone else.
export async function fetchVenueEventStats(venueId) {
  const { data, error } = await supabase.rpc('get_venue_event_stats', { vid: venueId })
  if (error) throw error
  const out = {}
  for (const r of data || []) out[r.event_id] = { views: r.views, saves: r.saves, going: r.going }
  return out
}

// Count an opening of an event's page. Once per browser per event per day, so
// refreshing does not inflate it; the database skips the venue's own team.
// Never throws: a missed view is not worth an error on the page.
export function recordEventView(eventId) {
  if (!UUID.test(String(eventId))) return
  const today = new Date().toISOString().slice(0, 10)
  const key = `whatson:viewed:${eventId}`
  try {
    if (localStorage.getItem(key) === today) return
    localStorage.setItem(key, today)
  } catch { /* private mode: count it anyway */ }
  supabase.rpc('record_event_view', { eid: eventId }).then(() => {}, () => {})
}

// ── Venue profile ───────────────────────────────────────────────────────────

// "@the.eagle", "instagram.com/the.eagle/" and "the.eagle" all mean the same
// account. Returns the bare handle, null for blank, or false if unusable.
export function normalizeInstagram(input) {
  const s = (input || '').trim()
  if (!s) return null
  const handle = s
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : false
}
