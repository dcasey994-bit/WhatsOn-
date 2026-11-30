import { supabase } from '../lib/supabase.js'
import { isNative } from '../lib/platform.js'
import { getAppVersionLabel } from '../lib/appVersion.js'

// Send feedback through the `feedback` function, which saves it and emails
// hello@. The version and device go with it so a report says which build it
// is about without the tester having to know.
export async function sendFeedback({ kind, message, page }) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  // The apps are served from the device, not whatsonapp.uk.
  const base = isNative() ? (import.meta.env.VITE_SITE_URL || 'https://whatsonapp.uk') : ''
  const appVersion = await getAppVersionLabel().catch(() => '')
  let res
  try {
    res = await fetch(`${base}/.netlify/functions/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ kind, message, page, appVersion, device: navigator.userAgent }),
    })
  } catch {
    throw new Error("Couldn't send — check you're online and try again.")
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Something went wrong (${res.status}). Please try again.`)
}
