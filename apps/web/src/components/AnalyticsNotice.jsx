import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { markTold, setUsageStats, usageStatsOn, wasTold } from '../lib/analytics.js'
import './AnalyticsNotice.css'

// Says once that visits are counted, with the way to turn it off. The Privacy
// page promises to say so in the app before a change like this takes effect,
// so nothing is sent until this has been on screen. It is not a question.
export default function AnalyticsNotice() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(() => !wasTold() && usageStatsOn())
  useEffect(() => { if (open) markTold() }, [open])
  if (!open) return null

  return (
    <div className="an-notice" role="status">
      <p>
        We count visits anonymously to improve the app.{' '}
        <button type="button" className="an-link" onClick={() => { setOpen(false); navigate('/privacy') }}>
          Find out more
        </button>
      </p>
      <div className="an-actions">
        <button type="button" className="an-off" onClick={() => { setUsageStats(false); setOpen(false) }}>Turn off</button>
        <button type="button" className="an-ok" onClick={() => setOpen(false)}>OK</button>
      </div>
    </div>
  )
}
