// Store screenshots of the live site, at the exact sizes the stores ask for.
// Run by .github/workflows/store-screenshots.yml (this cloud's network cannot
// reach whatsonapp.uk or the map tiles); the PNGs land in store/screenshots/.
//
//   SHOTS_EMAIL=… SHOTS_PASSWORD=… node scripts/store-screenshots.mjs   (needs `playwright`)
//
// The site below 1024px wide is the same code as the apps, so these are the
// app's screens. It signs in as a demo account (SHOTS_EMAIL / SHOTS_PASSWORD,
// GitHub secrets — the reviewer account), which sees the demo venues and
// events; signed out, only live venues show.

import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const SITE = process.env.SITE_URL || 'https://whatsonapp.uk'
const EMAIL = process.env.SHOTS_EMAIL
const PASSWORD = process.env.SHOTS_PASSWORD
const OUT = process.env.OUT_DIR || 'store/screenshots'
// Featured on the event and venue shots: a demo venue with a varied week
// (St John's Tavern — quiz, wings night, live music) and its Friday music
// night. Override with VENUE_ID / EVENT_ID; once the event has passed, its
// page still opens but shows it as past, so pick a newer one.
const VENUE_ID = process.env.VENUE_ID || '38d514b0-7e18-4a74-b5c2-f46ed2a61ca4'
const EVENT_ID = process.env.EVENT_ID || 'd85c69cf-9802-45a9-afc3-b4176a68e5e0'

// Clapham Common, in the middle of the demo venues (LAT / LNG to move it).
const HERE = {
  latitude: Number(process.env.LAT || 51.4618),
  longitude: Number(process.env.LNG || -0.1384),
}

const DEVICES = [
  // App Store "iPhone with Dynamic Island (medium display)", 6.1"/6.3":
  // 1206 × 2622. App Store Connect asks for this size (Dec 2026), and
  // refuses the 6.9" 1290 × 2796.
  { dir: 'iphone-6.3', width: 402, height: 874, scale: 3 },
  // Google Play phone: 1080 × 2160 (Play refuses anything longer than 2:1)
  { dir: 'android-phone', width: 360, height: 720, scale: 3 },
]

const SHOTS = [
  { name: '1-map', path: '/going-out/events/discover', map: true, busiest: true },
  { name: '2-list', path: '/going-out/events/browse', busiest: true },
  { name: '3-event', path: `/event/${EVENT_ID}` },
  { name: '4-venue', path: `/venue/${VENUE_ID}` },
  { name: '5-map-dark', path: '/going-out/events/discover', map: true, busiest: true, theme: 'dark' },
]

async function settle(page, shot) {
  // The live connection to Supabase keeps the network busy, so cap the wait.
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  if (shot.map) {
    await page.waitForSelector('.leaflet-tile-loaded', { timeout: 30000 })
    await page.waitForSelector('.leaflet-marker-icon', { timeout: 30000 }).catch(() => {})
  }
  if (shot.busiest) await pickBusiestDay(page, shot)
  for (const selector of shot.tap || []) {
    await page.locator(selector).first().click()
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(800)
  }
  // Let images fade in and the map finish easing to the location.
  await page.waitForTimeout(2500)
}

// Today may have nothing on: tap through the week's day chips and stay on
// the one showing the most (pins on the map, the "N events" count on Browse).
async function pickBusiestDay(page, shot) {
  const chips = page.locator('.day-strip .day-chip')
  const n = await chips.count()
  let best = 0, bestCount = -1
  for (let i = 0; i < n; i++) {
    await chips.nth(i).click()
    await page.waitForTimeout(400)
    const count = shot.map
      ? await page.locator('.leaflet-marker-icon').count()
      : parseInt(await page.locator('.event-count').innerText(), 10) || 0
    if (count > bestCount) { best = i; bestCount = count }
  }
  await chips.nth(best).click()
  console.log(`${shot.name}: day ${best} has ${bestCount}`)
  await page.waitForTimeout(800)
}

const browser = await chromium.launch()

// Sign in once; every shot reuses the session.
if (!EMAIL || !PASSWORD) {
  console.error('::error::Set the SHOTS_EMAIL and SHOTS_PASSWORD secrets (the demo reviewer account)')
  process.exit(1)
}
let session
{
  const context = await browser.newContext({ serviceWorkers: 'block' })
  await context.addInitScript(() => { try { localStorage.setItem('whatson_theme', 'light') } catch { /* ignore */ } })
  const page = await context.newPage()
  await page.goto(SITE + '/signin', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByRole('button', { name: 'Continue with Email' }).click()
  await page.locator('input[type=email]').fill(EMAIL)
  await page.locator('input[type=password]').fill(PASSWORD)
  await page.locator('button[type=submit]').click()
  try {
    await page.waitForURL(url => !url.pathname.startsWith('/signin'), { timeout: 30000 })
  } catch {
    console.error('::error::Could not sign in as the demo account — check SHOTS_EMAIL / SHOTS_PASSWORD')
    process.exit(1)
  }
  session = await context.storageState()
  await context.close()
  console.log('signed in')
}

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
      storageState: session,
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
