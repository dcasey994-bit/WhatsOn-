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

const LS_CHOICE = 'whatson_usage_choice'
const LS_OLD_OFF = 'whatson_usage_off'   // switched off before the pop-up asked

const read = k => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => {
  try { localStorage.setItem(k, v) } catch { /* private mode */ }
}

// ── The choice ─────────────────────────────────────────────────────────────

// 'on' | 'off' | null = not asked yet (PrivacyPrompt). Only 'on' sends.
let choice = read(LS_CHOICE)
if (choice !== 'on' && choice !== 'off') choice = read(LS_OLD_OFF) === '1' ? 'off' : null
let demo = false                      // a demo account, e.g. an app reviewer
const ownVenues = new Set()           // the person's own venues: not customers
let waiting = []                      // in memory, sent only if they accept
const listeners = new Set()

export function setUsageStats(on) {
  choice = on ? 'on' : 'off'
  write(LS_CHOICE, choice)
  const queued = waiting
  waiting = []
  if (on) queued.forEach(([name, props]) => track(name, props))
  listeners.forEach(fn => fn())
}

export function useUsageChoice() {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => choice)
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
  if (choice === 'off' || demo || !live()) return
  if (props.venue_id && ownVenues.has(String(props.venue_id))) return
  if (!choice) { if (waiting.length < 20) waiting.push([name, props]); return }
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
  if (choice !== 'on') return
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
