// Cut the area chosen in the crop screen out of a photo and return it as a
// JPEG File, no wider than MAX_WIDTH. `area` is in the photo's own pixels, as
// react-easy-crop reports it (onCropComplete's second argument).
//
// createImageBitmap with 'from-image' applies the EXIF rotation, the same way
// the <img> in the crop screen shows it, so the area lines up with what the
// person saw.

const MAX_WIDTH = 1600
const QUALITY = 0.85

// Whether this browser can open the photo at all. HEIC on desktop Chrome, for
// one, cannot be — those skip the crop screen and upload as they are.
export async function canDecode(file) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    bitmap.close?.()
    return true
  } catch {
    return false
  }
}

export async function cropImage(file, area) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_WIDTH / area.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(area.width * scale))
  canvas.height = Math.max(1, Math.round(area.height * scale))
  const ctx = canvas.getContext('2d')
  // JPEG has no transparency; a PNG logo would otherwise come out on black.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(
    bitmap,
    area.x, area.y, area.width, area.height,
    0, 0, canvas.width, canvas.height,
  )
  bitmap.close?.()

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  if (!blob) throw new Error('Could not crop the photo')
  const name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg'
  return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() })
}
