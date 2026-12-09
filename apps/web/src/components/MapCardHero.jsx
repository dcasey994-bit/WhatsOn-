// The picture across the top of a map card: the event's or venue's photo, or
// — most events have none yet — a soft banner in the category's colour with
// its icon, so the card never shows an empty box.
export default function MapCardHero({ image, color, icon, badge, badgeColor, onClose }) {
  return (
    <div
      className={`mc-hero ${image ? 'has-image' : 'is-banner'}`}
      style={image
        ? { backgroundImage: `url(${image})` }
        : { background: `linear-gradient(135deg, ${color}38, ${color}14 60%, var(--card))` }}
    >
      <div className="mc-grab" aria-hidden="true" />
      {!image && <span className="mc-hero-icon" aria-hidden="true">{icon}</span>}
      <button className="mc-close" onClick={onClose} aria-label="Close">✕</button>
      {badge && (
        <span className="mc-badge" style={{ background: badgeColor || color }}>
          {icon} {badge}
        </span>
      )}
    </div>
  )
}
