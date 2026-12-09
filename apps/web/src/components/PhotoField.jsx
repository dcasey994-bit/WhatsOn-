import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Cropper from 'react-easy-crop'
import { uploadEventImage } from '../data/eventsStore.js'
import { canDecode, cropImage } from '../lib/cropImage.js'
import './PhotoField.css'

// Event photos and venue cover photos come in two shapes, chosen on the crop
// screen: landscape (16:9, a photo) or portrait (4:5, a poster — the Instagram
// portrait size). Pages lay themselves out by the shape (migration 026), so
// what the venue frames is what people see.
const SHAPES = {
  landscape: { aspect: 16 / 9, label: 'Landscape' },
  portrait:  { aspect: 4 / 5,  label: 'Portrait (poster)' },
}

// The shape nearer the photo's own: taller than wide → portrait.
async function naturalShape(file) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const tall = bitmap.height > bitmap.width
    bitmap.close?.()
    return tall ? 'portrait' : 'landscape'
  } catch {
    return 'landscape'
  }
}

// A photo picker with a crop step: choose a photo, drag and zoom it inside the
// frame, then it is cut to that frame, shrunk and uploaded. `onChange` gets the
// public URL ('' when removed). `onBusyChange` lets the form disable its submit
// button while the crop screen is open or the upload is running.
// `shape` / `onShapeChange`: 'landscape' | 'portrait', picked on the crop screen.
export default function PhotoField({ label, hint, value, onChange, onBusyChange, onError, shape = 'landscape', onShapeChange }) {
  const inputRef = useRef(null)
  const [pending, setPending] = useState(null) // { file, src } while cropping
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [cropShape, setCropShape] = useState('landscape')
  const aspect = SHAPES[cropShape].aspect

  const busy = Boolean(pending) || uploading
  useEffect(() => { onBusyChange?.(busy) }, [busy, onBusyChange])

  // Release the preview's object URL when the crop screen closes.
  useEffect(() => () => { if (pending) URL.revokeObjectURL(pending.src) }, [pending])

  // Stop the page behind the crop screen scrolling while you drag.
  useEffect(() => {
    if (!pending) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [pending])

  async function upload(file) {
    setUploading(true)
    onError?.(null)
    try {
      onChange(await uploadEventImage(file))
    } catch {
      onError?.('Could not upload the photo. Please try a smaller JPG or PNG.')
    }
    setUploading(false)
  }

  async function handlePick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    // A GIF would lose its animation, and a photo this browser cannot open
    // cannot be shown to crop — both go up as they are, as before.
    const natural = await naturalShape(file)
    if (file.type === 'image/gif' || !(await canDecode(file))) {
      onShapeChange?.(natural)
      upload(file)
      return
    }
    setCropShape(natural)
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setArea(null)
    setPending({ file, src: URL.createObjectURL(file) })
  }

  async function handleUse() {
    const { file } = pending
    const chosen = area
    onShapeChange?.(cropShape)
    // Busy without a gap, so the form cannot be submitted mid-crop.
    setUploading(true)
    setPending(null)
    if (!chosen) { upload(file); return }
    let cropped
    try {
      cropped = await cropImage(file, chosen)
    } catch {
      cropped = file
    }
    upload(cropped)
  }

  return (
    <div className="photo-field">
      <span className="photo-field-label">{label}</span>
      {value && (
        <div
          className={`photo-field-preview ${shape === 'portrait' ? 'is-portrait' : ''}`}
          style={{ backgroundImage: `url(${value})`, aspectRatio: SHAPES[shape]?.aspect ?? SHAPES.landscape.aspect }}
          role="img"
          aria-label="Chosen photo"
        />
      )}
      <div className="photo-field-actions">
        <button type="button" className="photo-field-btn" onClick={() => inputRef.current?.click()} disabled={busy}>
          {uploading ? 'Uploading…' : value ? 'Change photo' : 'Choose photo'}
        </button>
        {value && !uploading && (
          <button type="button" className="photo-field-btn photo-field-remove" onClick={() => onChange('')}>
            Remove
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/*" onChange={handlePick} hidden />
      {hint && <span className="photo-field-hint">{hint}</span>}
      {onShapeChange && (
        <span className="photo-field-hint">
          {value
            ? `${shape === 'portrait' ? 'Portrait (poster)' : 'Landscape'}. To switch, tap Change photo and pick the other shape at the top of the crop screen.`
            : 'Landscape or portrait (for posters): you choose at the top of the crop screen after picking a photo.'}
        </span>
      )}

      {pending && createPortal(
        <div className="photo-crop" role="dialog" aria-modal="true" aria-label="Crop photo">
          <p className="photo-crop-title">Move and zoom to fit the frame</p>
          {onShapeChange && (
            <div className="photo-crop-shapes" role="group" aria-label="Shape">
              {Object.entries(SHAPES).map(([key, s]) => (
                <button
                  key={key}
                  type="button"
                  className={cropShape === key ? 'is-on' : ''}
                  aria-pressed={cropShape === key}
                  onClick={() => { setCropShape(key); setCrop({ x: 0, y: 0 }); setZoom(1) }}
                >
                  <span className={`photo-crop-shape-icon is-${key}`} aria-hidden="true" /> {s.label}
                </button>
              ))}
            </div>
          )}
          <div className="photo-crop-area">
            <Cropper
              image={pending.src}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
              // contain: the whole photo is on screen, so a poster already the
              // frame's shape fits it exactly rather than losing its sides.
              objectFit="contain"
              showGrid={false}
            />
          </div>
          <div className="photo-crop-controls">
            <label className="photo-crop-zoom">
              <span>Zoom</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                onChange={e => setZoom(Number(e.target.value))}
                aria-label="Zoom"
              />
            </label>
            <div className="photo-crop-buttons">
              <button type="button" className="photo-crop-cancel" onClick={() => setPending(null)}>Cancel</button>
              <button type="button" className="photo-crop-use" onClick={handleUse}>Use photo</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
