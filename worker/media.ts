import { getSessionUser } from './auth'
import type { Env } from './env'
import { json } from './http'

const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_IMAGES_PER_DAY = 20

type ImageContentType = 'image/jpeg' | 'image/png' | 'image/webp'

function detectImageType(bytes: Uint8Array): ImageContentType | null {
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

function isAnimatedImage(bytes: Uint8Array, type: ImageContentType): boolean {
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

function extensionForType(contentType: ImageContentType): string {
  if (contentType === 'image/png') return 'png'
  if (contentType === 'image/webp') return 'webp'
  return 'jpg'
}

export function cleanMediaUrl(value: unknown, env: Env): string | null {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (raw.length > 500) return null
  if (raw.startsWith('/api/v1/media/')) return raw
  const origin = env.MEDIA_PUBLIC_ORIGIN?.replace(/\/+$/, '')
  if (origin && raw.startsWith(`${origin}/media/`)) return raw
  return null
}

export function cleanMediaUrls(value: unknown, env: Env, max: number): string[] | null {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) return null
  if (value.length > max) return null
  const urls: string[] = []
  for (const item of value) {
    const cleaned = cleanMediaUrl(item, env)
    if (cleaned === null || cleaned === '') return null
    urls.push(cleaned)
  }
  return urls
}

export async function handleMediaApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response | null> {
  if (url.pathname === '/api/v1/media/upload') {
    if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, { status: 405 })
    const user = await getSessionUser(request, env)
    if (!user) return json({ ok: false, error: 'unauthorized' }, { status: 401 })

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return json({ ok: false, error: 'invalid_upload' }, { status: 400 })
    }
    const file = form.get('file')
    if (!file || typeof file === 'string') {
      return json({ ok: false, error: 'file_required' }, { status: 400 })
    }
    const blob = file as File
    if (blob.size <= 0 || blob.size > MAX_IMAGE_BYTES) {
      return json({ ok: false, error: 'file_too_large' }, { status: 413 })
    }

    const bytes = new Uint8Array(await blob.arrayBuffer())
    const detected = detectImageType(bytes)
    if (!detected) {
      return json({ ok: false, error: 'unsupported_image_type' }, { status: 415 })
    }
    if (blob.type && blob.type !== detected) {
      return json({ ok: false, error: 'unsupported_image_type' }, { status: 415 })
    }
    if (isAnimatedImage(bytes, detected)) {
      return json({ ok: false, error: 'animated_image_not_allowed' }, { status: 415 })
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const recent = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM image_uploads WHERE user_id = ? AND created_at >= ?',
    )
      .bind(user.id, since)
      .first<{ count: number }>()
    if ((recent?.count ?? 0) >= MAX_IMAGES_PER_DAY) {
      return json({ ok: false, error: 'upload_rate_limited' }, { status: 429 })
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const key = `media/${user.id}/${id}.${extensionForType(detected)}`
    const media = env.MEDIA
    if (media) {
      await media.put(key, bytes, {
        httpMetadata: {
          contentType: detected,
          cacheControl: 'public, max-age=31536000, immutable',
        },
      })
    } else if (env.MEDIA_KV) {
      await env.MEDIA_KV.put(key, bytes, { metadata: { contentType: detected } })
    } else {
      return json({ ok: false, error: 'media_storage_unavailable' }, { status: 503 })
    }

    try {
      await env.DB.prepare(
        `INSERT INTO image_uploads
           (id, user_id, storage_key, content_type, size, original_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(id, user.id, key, detected, bytes.length, blob.name || null, now)
        .run()
    } catch (error) {
      if (media) {
        await media.delete(key).catch(() => undefined)
      } else {
        await env.MEDIA_KV?.delete(key).catch(() => undefined)
      }
      throw error
    }

    const publicOrigin = env.MEDIA_PUBLIC_ORIGIN?.replace(/\/+$/, '')
    return json({
      ok: true,
      id,
      url: media && publicOrigin ? `${publicOrigin}/${key}` : `/api/v1/media/${id}`,
      contentType: detected,
      size: bytes.length,
    })
  }

  const match = url.pathname.match(/^\/api\/v1\/media\/([^/]+)$/)
  if (match) {
    if (request.method !== 'GET') return json({ ok: false, error: 'method_not_allowed' }, { status: 405 })
    const id = decodeURIComponent(match[1])
    const row = await env.DB.prepare(
      'SELECT storage_key, content_type FROM image_uploads WHERE id = ?',
    )
      .bind(id)
      .first<{ storage_key: string; content_type: string }>()
    if (!row) return json({ ok: false, error: 'not_found' }, { status: 404 })

    let bytes: ArrayBuffer | null = null
    if (env.MEDIA) {
      const object = await env.MEDIA.get(row.storage_key)
      if (object) bytes = await object.arrayBuffer()
    } else if (env.MEDIA_KV) {
      bytes = await env.MEDIA_KV.get(row.storage_key, 'arrayBuffer')
    }
    if (!bytes) return json({ ok: false, error: 'not_found' }, { status: 404 })

    return new Response(bytes, {
      headers: {
        'Content-Type': row.content_type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }

  return null
}
