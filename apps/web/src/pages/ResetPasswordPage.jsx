import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { verifyPasswordResetToken, setNewPassword, getPreferredMode } from '../data/authStore.js'
import { authErrorMessage } from '../data/authErrors.js'
import { homePathFor } from '../data/appMode.js'
import Wordmark from '../components/Wordmark.jsx'
import './SignInPage.css'

// Where the reset email lands.
//
// The link carries ?token_hash=…&type=recovery (the Reset Password template),
// which is exchanged here for a session. That works in any browser, which is
// the point: people ask from the app and open the email somewhere else.
//
// A link in Supabase's default format (?code=…) is still handled — supabase-js
// exchanges it on load — but only works in the browser that asked for it.

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  // checking → ready (ask for a password) → done; or expired
  const [stage, setStage] = useState('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const tokenHash = params.get('token_hash')

    async function check() {
      if (tokenHash) {
        try {
          await verifyPasswordResetToken(tokenHash)
          // The token is single use; keep it out of history and refreshes.
          window.history.replaceState(null, '', '/reset-password')
          if (active) setStage('ready')
        } catch {
          if (active) setStage('expired')
        }
        return
      }

      // No token: either a ?code= link that supabase-js is exchanging right
      // now, or someone who opened this page directly. Give the exchange a
      // moment to finish before deciding.
      for (let i = 0; i < 6 && active; i++) {
        const { data: { session } } = await supabase.auth.getSession()
        if (session) { if (active) setStage('ready'); return }
        await new Promise(r => setTimeout(r, 500))
      }
      if (active) setStage('expired')
    }

    check()
    return () => { active = false }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return }
    if (password !== confirm) { setError("Those passwords don't match."); return }
    setSaving(true)
    try {
      await setNewPassword(password)
      setStage('done')
    } catch (err) {
      const raw = (err?.message || '').toLowerCase()
      setError(raw.includes('different from the old')
        ? 'That is your current password — choose a new one.'
        : authErrorMessage(err))
    }
    setSaving(false)
  }

  return (
    <div className="signin-page">
      <div className="signin-glow" />
      <div className="signin-hero">
        <div className="signin-logo"><Wordmark /></div>
      </div>

      <div className="signin-buttons">
        {stage === 'checking' && (
          <p className="signin-sent">Checking your link…</p>
        )}

        {stage === 'expired' && (
          <>
            <p className="signin-error">
              This reset link has expired or has already been used.
            </p>
            <button className="signin-btn signin-email" onClick={() => navigate('/signin', { state: { forgot: true } })}>
              Send a new link
            </button>
          </>
        )}

        {stage === 'ready' && (
          <form className="signin-email-form" onSubmit={handleSubmit}>
            <p className="signin-form-title">Choose a new password</p>
            {error && <p className="signin-error">{error}</p>}
            <input
              type="password"
              className="signin-email-input"
              placeholder="New password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              autoFocus
              required
            />
            <input
              type="password"
              className="signin-email-input"
              placeholder="Type it again"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
            />
            <button type="submit" className="signin-btn signin-email-submit" disabled={saving}>
              {saving ? <span className="spinner spinner-dark" /> : null}
              Save new password
            </button>
          </form>
        )}

        {stage === 'done' && (
          <>
            <p className="signin-sent">
              ✅ Password updated.<br />
              You're signed in here. In the WhatsOn? app, sign in with your email and the new password.
            </p>
            <button className="signin-btn signin-email" onClick={() => navigate(homePathFor(getPreferredMode()), { replace: true })}>
              Carry on
            </button>
          </>
        )}
      </div>
    </div>
  )
}
