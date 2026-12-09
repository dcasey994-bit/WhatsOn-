import { kindInfo, formatWhen, specialNow } from '../data/specials.js'
import './Specials.css'

// A venue's Food & Drink Specials, as customers see them. `actions(special)`
// adds Edit / Remove for the venue's own team.
export default function SpecialsList({ specials, actions = null }) {
  if (!specials.length) return null
  return (
    <ul className="sp-list">
      {specials.map(s => {
        const kind = kindInfo(s.kind)
        const now = specialNow(s)
        return (
          <li key={s.id} className="sp-item">
            <span className="sp-icon" aria-hidden="true">{kind.icon}</span>
            <div className="sp-main">
              <p className="sp-name">
                {s.name}
                {s.price != null && Number(s.price) > 0 && <span className="sp-price">£{Number(s.price)}</span>}
              </p>
              <p className="sp-when">
                {now && <span className="sp-now">On now · until {now.until}</span>}
                {formatWhen(s)}
              </p>
              {s.details && <p className="sp-details">{s.details}</p>}
              {actions && <div className="sp-actions">{actions(s)}</div>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
