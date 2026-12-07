// Light or dark. Stored as 'light' | 'dark' | 'system' (follow the device).
//
// Nothing stored means they have not chosen yet: the app is light, and the
// first-run chooser (ThemeChooser.jsx) asks. Index.html applies the stored
// choice before the page draws, so there is no flash of the other theme.

import { isNative } from '../lib/platform.js'

const KEY = 'whatson_theme'

let listeners = []
function notify() { listeners.forEach(fn => fn()) }

const media = window.matchMedia('(prefers-color-scheme: light)')
media.addEventListener('change', () => { if (getTheme() === 'system') { apply(); notify() } })

function stored() {
  try { return localStorage.getItem(KEY) } catch { return null }
}

// Whether they have picked light, dark or auto yet.
export function hasChosenTheme() {
  const saved = stored()
  return saved === 'light' || saved === 'dark' || saved === 'system'
}

// What Settings shows as selected: 'system' | 'light' | 'dark'
export function getTheme() {
  const saved = stored()
  return saved === 'dark' || saved === 'system' ? saved : 'light'
}

// The theme actually in effect right now: 'light' | 'dark'
export function getResolvedTheme() {
  const theme = getTheme()
  if (theme === 'system') return media.matches ? 'light' : 'dark'
  return theme
}

function apply() {
  const resolved = getResolvedTheme()
  document.documentElement.dataset.theme = resolved
  // Browser and phone chrome (address bar, status bar on the website) match.
  const colour = resolved === 'light' ? '#f4f4f8' : '#0f0f14'
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = colour })
  // In the apps the clock and battery icons would otherwise follow the
  // phone's dark mode, and go white-on-light when the app is light.
  // Style.Light means dark icons, for a light background.
  if (isNative()) {
    import('@capacitor/status-bar')
      .then(({ StatusBar, Style }) => StatusBar.setStyle({ style: resolved === 'light' ? Style.Light : Style.Dark }))
      .catch(() => {})
  }
}

export function initTheme() {
  apply()
}

export function setTheme(theme) {
  try { localStorage.setItem(KEY, theme) } catch { /* not kept; still applied */ }
  apply()
  notify()
}

export function subscribeTheme(fn) {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}
