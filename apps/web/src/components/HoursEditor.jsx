import { DAYS, DAY_SHORT, defaultWeek } from '../data/openingHours.js'
import './HoursEditor.css'

// A week of times for the venue Edit screen: opening times or kitchen times.
// `value` is the week object (see openingHours.js) or null for "not set".
export default function HoursEditor({ label, hint, value, onChange, addLabel, removeLabel, defaults = ['12:00', '23:00'] }) {
  if (!value) {
    return (
      <div className="he">
        <span className="he-label">{label}</span>
        {hint && <span className="he-hint">{hint}</span>}
        <button type="button" className="he-add" onClick={() => onChange(defaultWeek(...defaults))}>
          + {addLabel}
        </button>
      </div>
    )
  }

  function setDay(day, next) {
    onChange({ ...value, [day]: next })
  }

  // The first open day's times, copied to every day.
  function copyToAll() {
    const first = DAYS.map(d => value[d]).find(Boolean) || { open: defaults[0], close: defaults[1] }
    onChange(Object.fromEntries(DAYS.map(d => [d, { ...first }])))
  }

  return (
    <div className="he">
      <span className="he-label">{label}</span>
      {hint && <span className="he-hint">{hint}</span>}
      <div className="he-grid">
        {DAYS.map(day => {
          const v = value[day]
          return (
            <div key={day} className={`he-row ${v ? '' : 'is-closed'}`}>
              <label className="he-day">
                <input
                  type="checkbox"
                  checked={Boolean(v)}
                  onChange={e => setDay(day, e.target.checked ? { open: defaults[0], close: defaults[1] } : null)}
                />
                {DAY_SHORT[day]}
              </label>
              {v ? (
                <span className="he-times">
                  <input
                    type="time"
                    value={v.open}
                    onChange={e => setDay(day, { ...v, open: e.target.value })}
                    aria-label={`${DAY_SHORT[day]} from`}
                    required
                  />
                  <span className="he-dash">–</span>
                  <input
                    type="time"
                    value={v.close}
                    onChange={e => setDay(day, { ...v, close: e.target.value })}
                    aria-label={`${DAY_SHORT[day]} until`}
                    required
                  />
                </span>
              ) : (
                <span className="he-closed">Closed</span>
              )}
            </div>
          )
        })}
      </div>
      <div className="he-tools">
        <button type="button" className="he-tool" onClick={copyToAll}>Same times every day</button>
        <button type="button" className="he-tool he-remove" onClick={() => onChange(null)}>{removeLabel}</button>
      </div>
      <span className="he-hint">A closing time after midnight is fine, e.g. 18:00 – 01:00.</span>
    </div>
  )
}
