// Photo helpers for Outfit & Photo Check. Everything happens on the device: the photo is resized and turned into a JPEG data URL
// that lives only in component state. It is never put in localStorage, the URL or a log.
const MAX_SIDE = 1024
const MAX_BYTES = 650 * 1024 // n8n refuses anything bigger than about this

export type Photo = { dataUrl: string; source: 'camera' | 'upload' }

export class PhotoError extends Error {
  kind: 'not_image' | 'unreadable' | 'too_big'
  constructor(kind: 'not_image' | 'unreadable' | 'too_big') { super(kind); this.kind = kind }
}

// Size of the image data inside a data URL, in bytes
function bytesOf(dataUrl: string): number {
  const i = dataUrl.indexOf(',')
  return Math.floor(((dataUrl.length - i - 1) * 3) / 4)
}

// Draws any image source on a canvas with the longest side at 1024 px and returns a JPEG data URL (quality 0.8, then lower if still large).
function toJpeg(src: CanvasImageSource, w: number, h: number): string {
  let scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  for (let attempt = 0; attempt < 3; attempt++) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new PhotoError('unreadable')
    ctx.fillStyle = '#fff' // PNG/WebP with see-through areas become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
    for (const q of [0.8, 0.7, 0.6]) {
      const url = canvas.toDataURL('image/jpeg', q)
      if (bytesOf(url) <= MAX_BYTES) return url
    }
    scale *= 0.8 // still big: shrink a little and try again
  }
  throw new PhotoError('too_big')
}

/** A file the student picked (upload). Phone photos are not rotated: the EXIF orientation is applied. */
export async function photoFromFile(file: File): Promise<Photo> {
  if (!file.type.startsWith('image/')) throw new PhotoError('not_image')
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError('unreadable')
  }
  try {
    return { dataUrl: toJpeg(bmp, bmp.width, bmp.height), source: 'upload' }
  } finally {
    bmp.close()
  }
}

/** A frame from the live camera view. The preview is mirrored on screen, but this is the normal (un-mirrored) frame. */
export function photoFromVideo(video: HTMLVideoElement): Photo {
  const w = video.videoWidth, h = video.videoHeight
  if (!w || !h) throw new PhotoError('unreadable')
  return { dataUrl: toJpeg(video, w, h), source: 'camera' }
}
