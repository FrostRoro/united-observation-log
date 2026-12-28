import type { Area } from 'react-easy-crop'

const MAX_CROP_EDGE = 4096

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to load image'))
    image.src = src
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Unable to encode image'))),
      type,
      quality,
    )
  })
}

export async function cropImageToFile(
  imageUrl: string,
  area: Area,
  fileName = 'event-cover',
): Promise<File> {
  const image = await loadImage(imageUrl)
  const cropWidth = Math.max(1, Math.round(area.width))
  const cropHeight = Math.max(1, Math.round(area.height))
  const scale = Math.min(1, MAX_CROP_EDGE / Math.max(cropWidth, cropHeight))

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(cropWidth * scale))
  canvas.height = Math.max(1, Math.round(cropHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create canvas')

  context.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    canvas.width,
    canvas.height,
  )

  let blob: Blob
  try {
    blob = await canvasToBlob(canvas, 'image/webp', 0.95)
  } catch {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.95)
  }
  const isWebp = blob.type === 'image/webp'
  return new File([blob], `${fileName}.${isWebp ? 'webp' : 'jpg'}`, {
    type: blob.type,
    lastModified: Date.now(),
  })
}
