import { supabase } from '../lib/supabase.js'
import { isNative } from '../lib/platform.js'

export const REPORT_REASONS = [
  { key: 'offensive', label: 'Offensive or inappropriate' },
  { key: 'misleading', label: 'Wrong or misleading details' },
  { key: 'spam', label: 'Spam, or not a real event' },
  { key: 'other', label: 'Something else' },
]

// Report an event (eventId) or a venue (venueId) through the `report`
// function, which saves it and emails hello@ (migration 021).
export async function sendReport({ eventId, venueId, reason, note }) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  // The apps are served from the device, not whatsonapp.uk.
  const base = isNative() ? (import.meta.env.VITE_SITE_URL || 'https://whatsonapp.uk') : ''
  let res
  try {
    res = await fetch(`${base}/.netlify/functions/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ eventId, venueId, reason, note }),
    })
  } catch {
    throw new Error("Couldn't send — check you're online and try again.")
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Something went wrong (${res.status}). Please try again.`)
}
