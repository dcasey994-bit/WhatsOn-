import { useNavigate } from 'react-router-dom'
import { tagInfo, featureInfo } from '../data/tags.js'
import { setAdvanced } from '../data/advancedSearch.js'
import { goingOutPath } from '../data/appMode.js'
import './AdvancedSearch.css'

/**
 * An event's tags and a venue's features as chips. Tapping one opens Browse
 * with Advanced search set to it — "more covers bands", "more beer gardens".
 *
 * featureView: where a feature leads — 'events' (events at venues with it) or
 * 'venues'. readOnly: the venue's own preview, where leaving would lose it.
 */
export default function TagChips({ tags = [], features = [], featureView = 'events', readOnly = false }) {
  const navigate = useNavigate()
  const items = [
    ...tags.map(k => ({ k, info: tagInfo(k), kind: 'tag' })),
    ...features.map(k => ({ k, info: featureInfo(k), kind: 'feature' })),
  ].filter(x => x.info)
  if (!items.length) return null

  function open({ k, kind }) {
    if (kind === 'tag') {
      setAdvanced({ tags: [k], dates: 'any' })
      navigate(goingOutPath('events', 'browse'))
    } else if (featureView === 'venues') {
      setAdvanced({ features: [k] })
      navigate(goingOutPath('venues', 'browse'))
    } else {
      setAdvanced({ features: [k], dates: 'any' })
      navigate(goingOutPath('events', 'browse'))
    }
  }

  return (
    <div className="tag-chips">
      {items.map(item => (
        <button
          key={`${item.kind}-${item.k}`}
          type="button"
          className={`tag-chip ${item.kind === 'feature' ? 'is-feature' : ''}`}
          onClick={readOnly ? undefined : () => open(item)}
          disabled={readOnly}
          title={readOnly ? undefined : `Find more: ${item.info.label}`}
        >
          <span aria-hidden="true">{item.info.icon}</span> {item.info.label}
        </button>
      ))}
    </div>
  )
}
