// Store screenshots of the live site, at the exact sizes the stores ask for.
// Run by .github/workflows/store-screenshots.yml (this cloud's network cannot
// reach whatsonapp.uk or the map tiles); the PNGs land in store/screenshots/.
//
//   node scripts/store-screenshots.mjs            (needs `playwright` installed)
//
// The site below 1024px wide is the same code as the apps, so these are the
// app's screens. EVENT_ID / VENUE_ID pick what is featured; the defaults are
// The Antelope's weekly quiz — pick a later date once that one has passed.

import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const SITE = process.env.SITE_URL || 'https://whatsonapp.uk'
const EVENT_ID = process.env.EVENT_ID || '32ca6248-e1b8-4e34-b9e4-35a9a635ef33'
const VENUE_ID = process.env.VENUE_ID || 'bf456f9a-0430-43d6-9c76-5fcb19fff917'
const OUT = process.env.OUT_DIR || 'store/screenshots'

// Clapham Common, so the map opens over the busy part of South London.
const HERE = { latitude: 51.4618, longitude: -0.1384 }

const DEVICES = [
  // App Store "iPhone 6.9-inch display": 1290 × 2796
  { dir: 'iphone-6.9', width: 430, height: 932, scale: 3 },
  // Google Play phone: 1080 × 2160 (Play refuses anything longer than 2:1)
  { dir: 'android-phone', width: 360, height: 720, scale: 3 },
]

const SHOTS = [
  { name: '1-map', path: '/going-out/events/discover', map: true },
  { name: '2-list', path: '/going-out/events/browse' },
  { name: '3-event', path: `/event/${EVENT_ID}` },
  { name: '4-venue', path: `/venue/${VENUE_ID}` },
  { name: '5-map-dark', path: '/going-out/events/discover', map: true, theme: 'dark' },
]

async function settle(page, shot) {
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
  if (shot.map) {
    await page.waitForSelector('.leaflet-tile-loaded', { timeout: 30000 })
    await page.waitForSelector('.leaflet-marker-icon', { timeout: 30000 }).catch(() => {})
  }
  // Let images fade in and the map finish easing to the location.
  await page.waitForTimeout(2500)
}

const browser = await chromium.launch()
let failed = 0
for (const device of DEVICES) {
  const dir = join(OUT, device.dir)
  mkdirSync(dir, { recursive: true })
  for (const shot of SHOTS) {
    const context = await browser.newContext({
      viewport: { width: device.width, height: device.height },
      deviceScaleFactor: device.scale,
      isMobile: true,
      hasTouch: true,
      geolocation: HERE,
      permissions: ['geolocation'],
      serviceWorkers: 'block',
      locale: 'en-GB',
      timezoneId: 'Europe/London',
    })
    // Skip the first-open light/dark question: it has been answered.
    await context.addInitScript(theme => {
      try { localStorage.setItem('whatson_theme', theme) } catch { /* ignore */ }
    }, shot.theme || 'light')
    const page = await context.newPage()
    try {
      await page.goto(SITE + shot.path, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await settle(page, shot)
      const file = join(dir, `${shot.name}.png`)
      await page.screenshot({ path: file })
      console.log('saved', file)
    } catch (err) {
      failed++
      console.error(`::error::${device.dir}/${shot.name}: ${err.message}`)
    }
    await context.close()
  }
}
await browser.close()
process.exit(failed ? 1 : 0)
