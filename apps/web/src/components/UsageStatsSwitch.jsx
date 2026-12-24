import { setUsageStats, useUsageChoice } from '../lib/analytics.js'
import '../pages/AccountSettingsPage.css'

// Account settings, and the Privacy page so it works without an account.
export default function UsageStatsSwitch() {
  const on = useUsageChoice() === 'on'
  return (
    <div className="settings-toggle-row" role="group" aria-label="Anonymous usage statistics">
      <button type="button" aria-pressed={on} className={`settings-toggle-btn ${on ? 'active' : ''}`} onClick={() => setUsageStats(true)}>On</button>
      <button type="button" aria-pressed={!on} className={`settings-toggle-btn ${on ? '' : 'active'}`} onClick={() => setUsageStats(false)}>Off</button>
    </div>
  )
}
