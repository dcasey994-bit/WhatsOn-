// The picture across the top of a map card: the event's or venue's photo. With
// no photo there is no banner, only a slim bar with the badge and ✕.
//
// A portrait image (a poster) would cover the map, so with `portrait` it is
// the slim bar too and the card shows the poster at the side — see
// MapCardPoster. Tapping a photo opens it full screen (`onImageClick`).
export default function MapCardHero({ image, color, icon, badge, badgeColor, onClose, portrait = false, onImageClick }) {
  if (portrait || !image) {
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
      className="mc-hero has-image"
      style={{ backgroundImage: `url(${image})` }}
    >
      {onImageClick && (
        <button type="button" className="mc-hero-tap" onClick={onImageClick} aria-label="View the full image" />
      )}
      <div className="mc-grab" aria-hidden="true" />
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
