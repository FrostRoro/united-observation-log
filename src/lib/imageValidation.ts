export type ImageContentType = 'image/jpeg' | 'image/png' | 'image/webp'

export function detectImageType(bytes: Uint8Array): ImageContentType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return null
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  )
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] +
    (bytes[offset + 1] << 8) +
    (bytes[offset + 2] << 16) +
    ((bytes[offset + 3] << 24) >>> 0)
  )
}

function fourcc(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3])
}

/**
 * Detection covers animated WebP (VP8X animation flag / ANIM chunk) and APNG
 * (acTL chunk before IDAT). JPEG is always treated as static.
 */
export function isAnimatedImage(bytes: Uint8Array, type: ImageContentType): boolean {
  if (type === 'image/jpeg') return false

  if (type === 'image/png') {
    let offset = 8
    while (offset + 12 <= bytes.length) {
      const length = readUint32BE(bytes, offset)
      const name = fourcc(bytes, offset + 4)
      if (name === 'acTL') return true
      if (name === 'IDAT') return false
      const next = offset + 12 + length
      if (next <= offset || next > bytes.length) return false
      offset = next
    }
    return false
  }

  if (type === 'image/webp') {
    let offset = 12
    while (offset + 8 <= bytes.length) {
      const name = fourcc(bytes, offset)
      const size = readUint32LE(bytes, offset + 4)
      if (name === 'VP8X' && offset + 9 <= bytes.length && (bytes[offset + 8] & 0x02) !== 0) {
        return true
      }
      if (name === 'ANIM') return true
      const next = offset + 8 + size + (size % 2)
      if (next <= offset || next > bytes.length) return false
      offset = next
    }
  }

  return false
}
