// The picture across the top of a map card: the event's or venue's photo, or
// — most events have none yet — a soft banner in the category's colour with
// its icon, so the card never shows an empty box.
//
// A portrait image (a poster) would cover the map, so with `portrait` this is
// only a slim bar (badge and ✕) and the card shows the poster at the side —
// see MapCardPoster. Tapping a photo opens it full screen (`onImageClick`).
export default function MapCardHero({ image, color, icon, badge, badgeColor, onClose, portrait = false, onImageClick }) {
  if (portrait) {
    return (
      <div className="mc-hero is-slim">
        <div className="mc-grab" aria-hidden="true" />
        {badge && (
          <span className="mc-badge" style={{ background: badgeColor || color }}>
            {icon} {badge}
          </span>
        )}
        <button className="mc-close" onClick={onClose} aria-label="Close">✕</button>
      </div>
    )
  }
  return (
    <div
      className={`mc-hero ${image ? 'has-image' : 'is-banner'}`}
      style={image
        ? { backgroundImage: `url(${image})` }
        : { background: `linear-gradient(135deg, ${color}38, ${color}14 60%, var(--card))` }}
    >
      {image && onImageClick && (
        <button type="button" className="mc-hero-tap" onClick={onImageClick} aria-label="View the full image" />
      )}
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

// The poster beside the card's title, for a portrait image.
export function MapCardPoster({ image, onClick, children }) {
  return (
    <div className="mc-poster-row">
      <button
        type="button"
        className="mc-poster"
        style={{ backgroundImage: `url(${image})` }}
        onClick={onClick}
        aria-label="View the full image"
      />
      <div className="mc-poster-text">{children}</div>
    </div>
  )
}
