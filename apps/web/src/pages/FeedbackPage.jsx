import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Header from '../components/Header.jsx'
import { sendFeedback } from '../data/feedbackStore.js'
import './FeedbackPage.css'

const KINDS = [
  { key: 'problem', label: '🐞 Something’s not working' },
  { key: 'idea', label: '💡 An idea' },
  { key: 'other', label: '💬 Something else' },
]

const PROMPT = {
  problem: 'What happened, and what did you expect? The more detail the better.',
  idea: 'What would make WhatsOn? better for you?',
  other: 'What’s on your mind?',
}

const MAX = 2000

export default function FeedbackPage() {
  const navigate = useNavigate()
  const location = useLocation()
  // The screen they were on when they opened the menu — useful for "this is broken".
  const fromPage = location.state?.from || null
  const [kind, setKind] = useState('problem')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!message.trim() || sending) return
    setSending(true)
    setError(null)
    try {
      await sendFeedback({ kind, message: message.trim(), page: fromPage })
      setSent(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="feedback-page">
      <Header title="Send feedback" />
      <div className="fb-body">
        {sent ? (
          <section className="fb-card fb-done" role="status">
            <div className="fb-done-tick" aria-hidden="true">✓</div>
            <h2 className="fb-title">Thanks — we’ve got it</h2>
            <p className="fb-text">Every message is read by the WhatsOn? team. If we need more detail we’ll reply to your email.</p>
            <div className="fb-actions">
              <button className="fb-btn fb-btn-quiet" onClick={() => { setSent(false); setMessage('') }}>Send another</button>
              <button className="fb-btn" onClick={() => navigate(-1)}>Done</button>
            </div>
          </section>
        ) : (
          <form className="fb-card" onSubmit={submit}>
            <p className="fb-text">Found a problem or have an idea? Tell us — it goes straight to the team.</p>

            <div className="fb-kinds" role="radiogroup" aria-label="What is it about?">
              {KINDS.map(k => (
                <button
                  key={k.key}
                  type="button"
                  role="radio"
                  aria-checked={kind === k.key}
                  className={`fb-kind ${kind === k.key ? 'active' : ''}`}
                  onClick={() => setKind(k.key)}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <textarea
              aria-label="Your message"
              className="fb-input"
              rows={7}
              maxLength={MAX}
              placeholder={PROMPT[kind]}
              value={message}
              onChange={e => setMessage(e.target.value)}
            />
            <p className="fb-small">
              We’ll include your app version and phone type to help us fix things.
              {message.length > MAX - 200 && <span> {MAX - message.length} characters left.</span>}
            </p>

            {error && <p className="fb-error" role="alert">{error}</p>}

            <button className="fb-btn" type="submit" disabled={!message.trim() || sending}>
              {sending ? 'Sending…' : 'Send'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
