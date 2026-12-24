import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { isNative } from '../lib/platform.js'
import { APP_STORE_URL, PLAY_URL, PLAY_PUBLIC } from '../lib/appStores.js'
import { track } from '../lib/analytics.js'
import Wordmark from './Wordmark.jsx'
import './AppBanner.css'

// "Get the app" strip at the top of the website on phones. Safari on iPhone
// gets Apple's own Smart App Banner instead (the apple-itunes-app meta tag in
// index.html), so this one stays out of its way there. Never in the apps
// or on a computer; closing it keeps it away for 30 days. It does show in the
// website shortcut some Android phones installed, to move them to the app.
const DISMISS_KEY = 'whatson_app_banner_closed'
const DISMISS_DAYS = 30
const NOT_HERE = ['/privacy', '/terms', '/reset-password', '/delete-account']

function whichStore() {
  if (isNative() || typeof navigator === 'undefined') return null
  const ua = navigator.userAgent
  const iphone = /iPhone|iPod/.test(ua)
  if (iphone) {
    // Safari shows Apple's banner; every other iPhone browser announces itself.
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV/.test(ua)
    return otherBrowser ? 'apple' : null
  }
  if (/Android/.test(ua) && /Mobile/.test(ua)) return PLAY_PUBLIC ? 'google' : null
  return null
}

function recentlyClosed() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY))
    return t > 0 && Date.now() - t < DISMISS_DAYS * 864e5
  } catch {
    return false
  }
}

export default function AppBanner() {
  const location = useLocation()
  const [store] = useState(whichStore)
  const [closed, setClosed] = useState(recentlyClosed)
  const show = Boolean(store) && !closed && !NOT_HERE.includes(location.pathname)

  // Full-height pages (the map) subtract the banner so they still fit.
  useEffect(() => {
    const root = document.documentElement.style
    if (show) root.setProperty('--app-banner-h', '64px')
    else root.removeProperty('--app-banner-h')
    return () => root.removeProperty('--app-banner-h')
  }, [show])

  if (!show) return null

  function close() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch { /* private mode */ }
    setClosed(true)
  }

  const apple = store === 'apple'
  return (
    <div className="app-banner" role="region" aria-label="Get the WhatsOn? app">
      <button type="button" className="app-banner-close" onClick={close} aria-label="Close">✕</button>
      <img className="app-banner-icon" src="/icons/icon-192.png" alt="" width="40" height="40" />
      <div className="app-banner-text">
        <Wordmark className="app-banner-name" />
        <span className="app-banner-sub">
          Free on {apple ? 'the App Store' : 'Google Play'}
        </span>
      </div>
      <a className="app-banner-get" href={apple ? APP_STORE_URL : PLAY_URL} rel="noopener" onClick={() => track('get_app_tapped', { store })}>
        Get
      </a>
    </div>
  )
}
