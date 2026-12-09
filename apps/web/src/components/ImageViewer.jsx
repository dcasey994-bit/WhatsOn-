import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import './ImageViewer.css'

// An event's or venue's image, full screen and uncropped — for reading the
// small print on a poster. Tap the picture to zoom in (drag to look around),
// tap again to zoom out; ✕, Escape or Back closes.
export default function ImageViewer({ src, alt = '', onClose }) {
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return createPortal(
    <div className="iv" role="dialog" aria-modal="true" aria-label={alt || 'Image'}>
      <div className={`iv-scroll ${zoomed ? 'is-zoomed' : ''}`}>
        <img
          src={src}
          alt={alt}
          className="iv-img"
          onClick={() => setZoomed(z => !z)}
          draggable={false}
        />
      </div>
      <button type="button" className="iv-close" onClick={onClose} aria-label="Close">✕</button>
      <p className="iv-hint">{zoomed ? 'Tap to zoom out' : 'Tap to zoom in'}</p>
    </div>,
    document.body,
  )
}

