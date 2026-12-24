import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { hasChosenTheme, setTheme } from '../data/themeStore.js'
import AnalyticsNotice from './AnalyticsNotice.jsx'
import Wordmark from './Wordmark.jsx'
import './ThemeChooser.css'

// Pages people reach from a link in an email or a store listing, where a
// question first would be in the way. They stay light until asked elsewhere.
const NOT_HERE = ['/privacy', '/terms', '/reset-password', '/delete-account']

// First open: light or dark? Until they pick, the app is light (themeStore),
// so closing the app or tapping Skip leaves it light. Asked once; Settings →
// Appearance changes it later.
export default function ThemeChooser() {
  const location = useLocation()
  const [open, setOpen] = useState(() => !hasChosenTheme())

  if (NOT_HERE.includes(location.pathname)) return null
  // One thing at a time: the note about usage counts waits for this.
  if (!open) return <AnalyticsNotice />

  function choose(theme) {
    setTheme(theme)
    setOpen(false)
  }

  return (
    <div className="tc-backdrop" role="dialog" aria-modal="true" aria-labelledby="tc-title">
      <div className="tc-sheet">
        <Wordmark className="tc-logo" />
        <h2 id="tc-title" className="tc-title">Light or dark?</h2>
        <p className="tc-sub">Pick how WhatsOn? looks. You can change it any time in Settings.</p>

        <div className="tc-options">
          <button type="button" className="tc-option" onClick={() => choose('light')}>
            <span className="tc-preview tc-preview-light" aria-hidden="true">
              <span className="tc-bar" /><span className="tc-pill" /><span className="tc-line" /><span className="tc-line tc-short" />
            </span>
            <span className="tc-label">☀️ Light</span>
          </button>
          <button type="button" className="tc-option" onClick={() => choose('dark')}>
            <span className="tc-preview tc-preview-dark" aria-hidden="true">
              <span className="tc-bar" /><span className="tc-pill" /><span className="tc-line" /><span className="tc-line tc-short" />
            </span>
            <span className="tc-label">🌙 Dark</span>
          </button>
        </div>

        <button type="button" className="tc-skip" onClick={() => choose('light')}>Skip for now</button>
      </div>
    </div>
  )
}
