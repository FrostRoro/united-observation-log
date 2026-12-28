import imageCompression from 'browser-image-compression'
import { detectImageType, isAnimatedImage } from './imageValidation'

export const MAX_INPUT_IMAGE_BYTES = 10 * 1024 * 1024
export const TARGET_IMAGE_BYTES = 1 * 1024 * 1024
export const MAX_OUTPUT_IMAGE_BYTES = 2 * 1024 * 1024

export class ImageCompressionError extends Error {
  code:
    | 'input_too_large'
    | 'output_too_large'
    | 'animated_image_not_allowed'
    | 'compression_failed'

  constructor(
    code:
      | 'input_too_large'
      | 'output_too_large'
      | 'animated_image_not_allowed'
      | 'compression_failed',
    message: string,
  ) {
    super(message)
    this.name = 'ImageCompressionError'
    this.code = code
  }
}

const baseOptions = {
  useWebWorker: true,
  // Self-hosted so compression never depends on the library's default jsDelivr CDN.
  libURL: '/vendor/browser-image-compression.js',
  fileType: 'image/webp',
  initialQuality: 0.9,
  maxIteration: 10,
  preserveExif: false,
}

export async function ensureStaticImage(file: File): Promise<void> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = detectImageType(bytes)
  if (type && isAnimatedImage(bytes, type)) {
    throw new ImageCompressionError(
      'animated_image_not_allowed',
      'Animated images are not allowed.',
    )
  }
}

export async function compressImage(
  file: File,
  options: { targetBytes?: number; maxOutputBytes?: number; maxWidthOrHeight?: number } = {},
): Promise<File> {
  const targetBytes = options.targetBytes ?? TARGET_IMAGE_BYTES
  const maxOutputBytes = options.maxOutputBytes ?? MAX_OUTPUT_IMAGE_BYTES
  const maxWidthOrHeight = options.maxWidthOrHeight
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new ImageCompressionError('input_too_large', 'Input image exceeds 10MB.')
  }
  await ensureStaticImage(file)
  if (file.size <= targetBytes) return file

  try {
    let compressed = await imageCompression(file, {
      ...baseOptions,
      maxSizeMB: targetBytes / (1024 * 1024),
      maxWidthOrHeight,
    })

    if (compressed.size > maxOutputBytes) {
      compressed = await imageCompression(file, {
        ...baseOptions,
        maxSizeMB: Math.max(0.1, (maxOutputBytes / (1024 * 1024)) * 0.9),
        maxWidthOrHeight: maxWidthOrHeight ?? 4096,
      })
    }

    if (compressed.size > maxOutputBytes) {
      throw new ImageCompressionError(
        'output_too_large',
        `Compressed image exceeds ${maxOutputBytes} bytes.`,
      )
    }

    // If compression did not beat a small original, keep the smaller file.
    if (compressed.size >= file.size && file.size <= maxOutputBytes) return file
    return compressed
  } catch (error) {
    if (error instanceof ImageCompressionError) throw error
    throw new ImageCompressionError(
      'compression_failed',
      error instanceof Error ? error.message : 'Image compression failed.',
    )
  }
}
