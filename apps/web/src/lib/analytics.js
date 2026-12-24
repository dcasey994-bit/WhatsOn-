// Anonymous usage counts, sent to PostHog (EU). Ten actions, no more: see
// docs/posthog-plan.md before adding one, and the store privacy forms.
//
// Sent by hand rather than with posthog-js, which is large and adds the page
// address, referrer, screen size and more to every event (our reset-password
// links carry a token). This is its "cookieless" format: no id is stored on
// the device or sent; PostHog's servers tell visits apart for a day. It needs
// "cookieless tracking" switched on in the PostHog project.
//
// Never send: email, name, user id, location, or anything somebody typed.
import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import { isNative } from './platform.js'

// Public by design: it can only add events. Not a secret.
const KEY = 'phc_m77KRdmX9u8LNPgZaGT7mgnWs9NKfUi2mYfhi27rpkM6'
const ENDPOINT = 'https://eu.i.posthog.com/e/'
const HOST = 'whatsonapp.uk'

const LS_OFF = 'whatson_usage_off'
const LS_TOLD = 'whatson_usage_told'

const read = k => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* private mode */ }
}

// ── The switch ─────────────────────────────────────────────────────────────

let off = read(LS_OFF) === '1'
let told = read(LS_TOLD) === '1'      // the notice has been on screen
let demo = false                      // a demo account, e.g. an app reviewer
const ownVenues = new Set()           // the person's own venues: not customers
let waiting = []                      // until the notice has been shown
const listeners = new Set()

export const usageStatsOn = () => !off
export const wasTold = () => told

export function setUsageStats(on) {
  off = !on
  write(LS_OFF, on ? null : '1')
  if (off) waiting = []
  listeners.forEach(fn => fn())
}

export function useUsageStats() {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, usageStatsOn)
}

// Nothing is sent before people have been told (AnalyticsNotice).
export function markTold() {
  if (told) return
  told = true
  write(LS_TOLD, '1')
  const queued = waiting
  waiting = []
  queued.forEach(([name, props]) => track(name, props))
}

export function markDemo() { demo = true; waiting = [] }
export function markOwnVenue(id) { ownVenues.add(String(id)) }

// ── Sending ────────────────────────────────────────────────────────────────

let version = null
async function appVersion() {
  if (!isNative()) return 'web'
  if (!version) {
    try {
      const { App } = await import('@capacitor/app')
      version = (await App.getInfo()).version
    } catch { version = 'unknown' }
  }
  return version
}

const live = () => isNative() || window.location.hostname === HOST

// Never throws and never waits: a missed count is not worth a problem on screen.
export function track(name, props = {}) {
  if (off || demo || !live()) return
  if (props.venue_id && ownVenues.has(String(props.venue_id))) return
  if (!told) { if (waiting.length < 20) waiting.push([name, props]); return }
  send(name, props).catch(() => {})
}

async function send(name, props) {
  const now = new Date()
  const properties = {
    ...props,
    platform: isNative() ? Capacitor.getPlatform() : 'web',
    app_version: await appVersion(),
    // What PostHog needs to count people for the day without an id.
    token: KEY,
    distinct_id: '$posthog_cookieless',
    $cookieless_mode: true,
    $raw_user_agent: navigator.userAgent,
    $host: HOST,
    $timezone: 'Europe/London',
    $process_person_profile: false,
    $geoip_disable: true,
  }
  if (off) return
  await fetch(ENDPOINT, {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      api_key: KEY,
      batch: [{ event: name, properties, timestamp: now.toISOString() }],
      sent_at: now.toISOString(),
    }),
  })
}
