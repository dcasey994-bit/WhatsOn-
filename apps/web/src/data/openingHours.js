// A venue's standard week: opening times and kitchen times (migration 022).
//
// Stored as jsonb, one key per day: { mon: { open: '12:00', close: '23:00' },
// tue: null, ... } — null is closed that day. The whole value is null when the
// venue has not set it (kitchen: also when they have no kitchen to show).
// A close at or before the open time means after midnight: 18:00–01:00.
// Times are London local, as the venue thinks of them.

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const DAY_SHORT = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }
export const DAY_LONG = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

// A starting week for the editor.
export function defaultWeek(open = '12:00', close = '23:00') {
  return Object.fromEntries(DAYS.map(d => [d, { open, close }]))
}

// Keep only well-formed days; null if nothing was set at all.
export function cleanWeek(week) {
  if (!week || typeof week !== 'object') return null
  const out = {}
  for (const d of DAYS) {
    const v = week[d]
    out[d] = v && TIME.test(v.open) && TIME.test(v.close) && v.open !== v.close ? { open: v.open, close: v.close } : null
  }
  return out
}

export function hasHours(week) {
  return Boolean(week && DAYS.some(d => week[d]))
}

// 24-hour, as events show their times (19:30 – 22:00).
export function formatRange(v) {
  return v ? `${v.open} – ${v.close}` : 'Closed'
}

// Consecutive days with the same times, for a compact list:
// [{ label: 'Mon – Thu', text: '12:00 – 23:00' }, { label: 'Fri – Sat', ... }]
export function summarise(week) {
  if (!hasHours(week)) return []
  const rows = []
  for (const d of DAYS) {
    const text = formatRange(week[d])
    const last = rows[rows.length - 1]
    if (last && last.text === text) last.to = d
    else rows.push({ from: d, to: d, text })
  }
  return rows.map(r => ({
    label: r.from === r.to ? DAY_SHORT[r.from] : `${DAY_SHORT[r.from]} – ${DAY_SHORT[r.to]}`,
    text: r.text,
  }))
}

// Day key and minutes past midnight, in London, for a moment.
function londonNow(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now)
  const get = t => parts.find(p => p.type === t)?.value
  const day = get('weekday').toLowerCase().slice(0, 3)
  return { day, mins: Number(get('hour')) * 60 + Number(get('minute')) }
}

const toMins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const prevDay = d => DAYS[(DAYS.indexOf(d) + 6) % 7]
const nextDay = d => DAYS[(DAYS.indexOf(d) + 1) % 7]

// Where things stand now: { open: true, until: '23:00' } or
// { open: false, opens: '12:00', when: 'today' | 'tomorrow' | 'Fri' } or null
// when the venue has not set any times.
export function statusNow(week, now = new Date()) {
  if (!hasHours(week)) return null
  const { day, mins } = londonNow(now)

  // Still open from yesterday's late night?
  const y = week[prevDay(day)]
  if (y && toMins(y.close) <= toMins(y.open) && mins < toMins(y.close)) {
    return { open: true, until: y.close }
  }
  const t = week[day]
  if (t) {
    const o = toMins(t.open)
    const c = toMins(t.close)
    const overnight = c <= o
    if (mins >= o && (overnight || mins < c)) return { open: true, until: t.close }
    if (mins < o) return { open: false, opens: t.open, when: 'today' }
  }
  // Next day it opens.
  let d = day
  for (let i = 1; i <= 7; i++) {
    d = nextDay(d)
    if (week[d]) return { open: false, opens: week[d].open, when: i === 1 ? 'tomorrow' : DAY_SHORT[d] }
  }
  return null
}

// One short line: 'Open until 23:00', 'Opens 12:00', 'Opens Fri 12:00'.
export function statusText(status, { kitchen = false } = {}) {
  if (!status) return null
  if (status.open) return kitchen ? `Kitchen open until ${status.until}` : `Open until ${status.until}`
  const what = kitchen ? 'Kitchen opens' : 'Opens'
  if (status.when === 'today') return `${what} ${status.opens}`
  if (status.when === 'tomorrow') return `${what} tomorrow ${status.opens}`
  return `${what} ${status.when} ${status.opens}`
}

// Which day is today in London, for highlighting it in the week list.
export function todayKeyLondon(now = new Date()) {
  return londonNow(now).day
}

// The day key ('mon'…) of a YYYY-MM-DD date.
export function dayKeyOf(dateKey) {
  return DAYS[(new Date(`${dateKey}T00:00:00`).getDay() + 6) % 7]
}

// Open at this time ('19:30') on this day? Counts the previous night's
// opening if it runs past midnight. null when the venue has set no times.
export function openAt(week, day, time) {
  if (!hasHours(week) || !time) return null
  const m = toMins(time)
  const y = week[prevDay(day)]
  if (y && toMins(y.close) <= toMins(y.open) && m < toMins(y.close)) return true
  const t = week[day]
  if (!t) return false
  const o = toMins(t.open), c = toMins(t.close)
  return m >= o && (c <= o || m < c)
}

// Open after 23:00 on this day (or, with no day, on any day).
export function opensLate(week, day) {
  if (!hasHours(week)) return false
  const late = v => v && (toMins(v.close) <= toMins(v.open) || toMins(v.close) > 23 * 60)
  return day ? Boolean(late(week[day])) : DAYS.some(d => late(week[d]))
}
