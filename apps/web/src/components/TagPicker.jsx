import './TagPicker.css'

/**
 * Tick-chips for the venue's forms: features on Edit venue, tags on an event.
 * options: [{ key, label, icon }]. max: how many may be picked (greys the rest).
 */
export default function TagPicker({ options, value, onChange, max = Infinity }) {
  const full = value.length >= max
  return (
    <div className="tag-picker">
      {options.map(o => {
        const on = value.includes(o.key)
        return (
          <button
            key={o.key}
            type="button"
            className={`tp-chip ${on ? 'is-on' : ''}`}
            aria-pressed={on}
            disabled={!on && full}
            onClick={() => onChange(on ? value.filter(k => k !== o.key) : [...value, o.key])}
          >
            <span aria-hidden="true">{on ? '✓' : o.icon}</span> {o.label}
          </button>
        )
      })}
    </div>
  )
}
