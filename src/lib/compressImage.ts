import imageCompression from 'browser-image-compression'

export const MAX_INPUT_IMAGE_BYTES = 10 * 1024 * 1024
export const TARGET_IMAGE_BYTES = 1 * 1024 * 1024
export const MAX_OUTPUT_IMAGE_BYTES = 2 * 1024 * 1024

export class ImageCompressionError extends Error {
  code: 'input_too_large' | 'output_too_large' | 'compression_failed'

  constructor(
    code: 'input_too_large' | 'output_too_large' | 'compression_failed',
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

export async function compressImage(file: File): Promise<File> {
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new ImageCompressionError('input_too_large', 'Input image exceeds 10MB.')
  }
  if (file.size <= TARGET_IMAGE_BYTES) return file

  try {
    let compressed = await imageCompression(file, {
      ...baseOptions,
      maxSizeMB: TARGET_IMAGE_BYTES / (1024 * 1024),
    })

    if (compressed.size > MAX_OUTPUT_IMAGE_BYTES) {
      compressed = await imageCompression(file, {
        ...baseOptions,
        maxSizeMB: 0.9,
        maxWidthOrHeight: 4096,
      })
    }

    if (compressed.size > MAX_OUTPUT_IMAGE_BYTES) {
      throw new ImageCompressionError('output_too_large', 'Compressed image exceeds 2MB.')
    }

    // If compression did not beat a small original, keep the smaller file.
    if (compressed.size >= file.size && file.size <= MAX_OUTPUT_IMAGE_BYTES) return file
    return compressed
  } catch (error) {
    if (error instanceof ImageCompressionError) throw error
    throw new ImageCompressionError(
      'compression_failed',
      error instanceof Error ? error.message : 'Image compression failed.',
    )
  }
}
