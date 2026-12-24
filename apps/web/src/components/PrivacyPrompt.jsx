import { useNavigate } from 'react-router-dom'
import { setUsageStats, useUsageChoice } from '../lib/analytics.js'
import './PrivacyPrompt.css'

// The usual privacy pop-up. Nothing is counted unless they accept; until they
// choose it stays, without blocking the page. Both buttons carry the same
// weight on purpose: the ICO expects refusing to be as easy as accepting.
export default function PrivacyPrompt() {
  const navigate = useNavigate()
  const choice = useUsageChoice()
  if (choice) return null

  return (
    <div className="pp-card" role="region" aria-labelledby="pp-title">
      <h2 id="pp-title" className="pp-title">Your privacy</h2>
      <p className="pp-text">
        We use anonymous analytics to improve WhatsOn?. See our{' '}
        <button type="button" className="pp-link" onClick={() => navigate('/privacy')}>Privacy Policy</button>.
      </p>
      <div className="pp-actions">
        <button type="button" className="pp-btn" onClick={() => setUsageStats(false)}>Decline</button>
        <button type="button" className="pp-btn" onClick={() => setUsageStats(true)}>Accept</button>
      </div>
    </div>
  )
}
