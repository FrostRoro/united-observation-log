import {
  clearedSessionCookie,
  createSession,
  deleteSession,
  getSessionUser,
  hashPassword,
  isAdmin,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  sessionCookie,
  SESSION_TTL_MS,
  toPublicUser,
  verifyPassword,
  type IdentityRow,
  type UserRow,
} from './auth'
import {
  issueVerificationEmail,
  lastVerificationEmailAt,
  verificationEmailsInLastHour,
  verifyEmailToken,
} from './email'
import { DEFAULT_EMOJIS, EMOJI_OPTIONS, pickTopEmojis } from './emojis'
import { CHARACTERS, resolveCharacterTag } from './characters'
import type { Env } from './env'
import { json, readJson } from './http'
import { canManageContent, handleContentApi } from './content'
import { cleanMediaUrl, cleanMediaUrls, handleMediaApi } from './media'
import { computeDeityScore } from './score'
import { requestPasswordReset, resetPasswordWithCode } from './passwordReset'
import { handleSocialApi } from './social'
import { recentShanghaiDates, shanghaiDate } from './traffic'
import { uidFromIndex } from './uid'
import { verificationPage } from './verify-page'
import { verifyTurnstile } from './turnstile'

export type { Env }

const APP_VERSION = 'V0.2-0020'

const methodNotAllowed = () => json({ ok: false, error: 'method_not_allowed' }, { status: 405 })
const unauthorized = () => json({ ok: false, error: 'unauthorized' }, { status: 401 })

const forbidden = () => json({ ok: false, error: 'forbidden' }, { status: 403 })
const invalidInput = () => json({ ok: false, error: 'invalid_input' }, { status: 400 })

const VERIFICATION_COOLDOWN_MS = 60 * 1000
const VERIFICATION_HOURLY_LIMIT = 3
const SITE_URL_FALLBACK = 'https://log.unitedobs.com'

async function requireAdmin(request: Request, env: Env): Promise<{ user: UserRow } | Response> {
  const user = await getSessionUser(request, env)
  if (!user) return unauthorized()
  if (!isAdmin(user)) return forbidden()
  return { user }
}

function cleanText(value: unknown, maxLength = 5000): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

const X_USERNAME_PATTERN = /^[a-z0-9_]{1,15}$/

function normalizeXUsername(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : ''
}

interface ProtagonistItem {
  userId: string | null
  uid: string | null
  displayName: string
  name: string
}

async function loadProtagonists(env: Env, entryId: string): Promise<ProtagonistItem[]> {
  const result = await env.DB.prepare(
    `SELECT mp.user_id AS userId, mp.name,
            u.id AS uid, u.display_name AS displayName
       FROM moment_protagonists mp
       LEFT JOIN users u ON u.id = mp.user_id
      WHERE mp.entry_id = ?
      ORDER BY mp.id ASC`,
  )
    .bind(entryId)
    .all<{ userId: string | null; name: string; uid: string | null; displayName: string | null }>()
  return (result.results ?? []).map((row) => ({
    userId: row.userId,
    uid: row.userId ? `#${row.userId}` : null,
    displayName: row.displayName || row.name || '观测者',
    name: row.name || row.displayName || '观测者',
  }))
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isValidGroupLink(value: string): boolean {
  return (
    value.length <= 500 &&
    (value.startsWith('https://') || value.startsWith('http://') || value.startsWith('mqqapi://'))
  )
}

async function handleAuth(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname

  if (path === '/api/v1/users/search' && request.method === 'GET') {
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40)
    if (!q) return json({ ok: true, users: [] })
    const uidQuery = q.replace(/^#/, '')
    const result = await env.DB.prepare(
      `SELECT id, display_name
         FROM users
        WHERE status = 'active'
          AND (UPPER(id) = UPPER(?) OR display_name LIKE ? ESCAPE '\\')
        ORDER BY id ASC
        LIMIT 8`,
    )
      .bind(uidQuery, `%${q.replace(/[\\%_]/g, '\\$&')}%`)
      .all<{ id: string; display_name: string }>()
    return json({
      ok: true,
      users: (result.results ?? []).map((row) => ({
        uid: `#${row.id}`,
        displayName: row.display_name,
      })),
    })
  }

  if (path === '/api/v1/auth/config' && request.method === 'GET') {
    return json({
      ok: true,
      turnstileEnabled: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
      turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? null,
    })
  }

  if (path === '/api/v1/auth/providers' && request.method === 'GET') {
    return json({
      ok: true,
      providers: [
        { id: 'email', label: '邮箱', enabled: true },
        { id: 'wechat', label: '微信', enabled: false },
        { id: 'qq', label: 'QQ', enabled: false },
      ],
    })
  }

  if (path === '/api/v1/auth/verify-email') {
    if (request.method !== 'GET') return methodNotAllowed()
    const token = url.searchParams.get('token')?.trim() ?? ''
    const appOrigin = env.APP_ORIGIN ?? SITE_URL_FALLBACK
    if (!token) return verificationPage('invalid', appOrigin)
    const result = await verifyEmailToken(env, token)
    return verificationPage(result, appOrigin)
  }

  if (path === '/api/v1/auth/register') {
    if (request.method !== 'POST') return methodNotAllowed()
    const body = await readJson<{
      email?: unknown
      password?: unknown
      confirmPassword?: unknown
      displayName?: unknown
      turnstileToken?: unknown
    }>(request)
    const email = normalizeEmail(body?.email)
    if (!isValidEmail(email)) return json({ ok: false, error: 'invalid_email' }, { status: 400 })
    if (!isValidPassword(body?.password)) {
      return json({ ok: false, error: 'invalid_password' }, { status: 400 })
    }
    if (body?.confirmPassword !== body?.password) {
      return json({ ok: false, error: 'password_mismatch' }, { status: 400 })
    }
    if (body?.displayName !== undefined && typeof body.displayName !== 'string') {
      return json({ ok: false, error: 'invalid_nickname' }, { status: 400 })
    }
    const requestedName = typeof body?.displayName === 'string' ? body.displayName.trim() : ''
    if (Array.from(requestedName).length > 10) {
      return json({ ok: false, error: 'invalid_nickname' }, { status: 400 })
    }

    const turnstile = await verifyTurnstile(request, env, body?.turnstileToken, 'register')
    if (!turnstile.ok) {
      return json(
        { ok: false, error: turnstile.code },
        { status: turnstile.code === 'turnstile_unavailable' ? 503 : 400 },
      )
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>()
    if (existing) return json({ ok: false, error: 'email_taken' }, { status: 409 })

    const userCount = await env.DB.prepare('SELECT COUNT(*) AS count FROM users').first<{ count: number }>()
    const role = (userCount?.count ?? 0) === 0 ? 'admin' : 'user'

    const allocated = await env.DB.prepare(
      'UPDATE uid_allocator SET next_seq = next_seq + 1 WHERE id = 1 RETURNING next_seq',
    ).first<{ next_seq: number }>()
    if (!allocated) return json({ ok: false, error: 'uid_unavailable' }, { status: 500 })
    const uid = uidFromIndex(allocated.next_seq - 1)
    if (!uid) return json({ ok: false, error: 'uid_exhausted' }, { status: 409 })

    const passwordHash = await hashPassword(body.password)
    const displayName = requestedName || `联合观测者#${uid}`
    const now = new Date().toISOString()

    try {
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO users (id, display_name, email, password_hash, role, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        ).bind(uid, displayName, email, passwordHash, role, now, now),
        env.DB.prepare(
          `INSERT INTO login_identities (id, user_id, provider, provider_user_id, email, created_at)
           VALUES (?, ?, 'email', ?, ?, ?)`,
        ).bind(crypto.randomUUID(), uid, email, email, now),
      ])
    } catch (error) {
      console.error('register insert failed', error)
      return json({ ok: false, error: 'email_taken' }, { status: 409 })
    }

    const token = await createSession(env, uid)
    const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first<UserRow>()
    if (!user) return json({ ok: false, error: 'registration_failed' }, { status: 500 })
    const verificationEmailSent = await issueVerificationEmail(env, user)
    return json(
      { ok: true, user: toPublicUser(user), verificationEmailSent },
      { status: 201, headers: { 'Set-Cookie': sessionCookie(request, token, SESSION_TTL_MS / 1000) } },
    )
  }

  if (path === '/api/v1/auth/forgot-password') {
    if (request.method !== 'POST') return methodNotAllowed()
    const body = await readJson<{ email?: unknown }>(request)
    if (!body) return invalidInput()
    const result = await requestPasswordReset(env, body.email)
    if (result.ok) return json({ ok: true })
    if (result.error === 'invalid_email') {
      return json({ ok: false, error: 'invalid_email' }, { status: 400 })
    }
    if (result.error === 'reset_rate_limited') {
      const retryAfter = result.retryAfterSeconds ?? 60
      return json(
        { ok: false, error: 'reset_rate_limited', retryAfterSeconds: retryAfter },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } },
      )
    }
    return json({ ok: false, error: 'email_send_failed' }, { status: 502 })
  }

  if (path === '/api/v1/auth/reset-password') {
    if (request.method !== 'POST') return methodNotAllowed()
    const body = await readJson<{
      email?: unknown
      code?: unknown
      password?: unknown
      confirmPassword?: unknown
    }>(request)
    if (!body) return invalidInput()
    if (body.password !== body.confirmPassword) {
      return json({ ok: false, error: 'password_mismatch' }, { status: 400 })
    }
    const result = await resetPasswordWithCode(env, body.email, body.code, body.password)
    if (result.ok) return json({ ok: true })
    if (result.error === 'reset_code_too_many_attempts') {
      return json({ ok: false, error: 'reset_code_too_many_attempts' }, { status: 429 })
    }
    if (result.error === 'reset_code_expired') {
      return json({ ok: false, error: 'reset_code_expired' }, { status: 400 })
    }
    if (result.error === 'invalid_password') {
      return json({ ok: false, error: 'invalid_password' }, { status: 400 })
    }
    return json({ ok: false, error: 'invalid_reset_code' }, { status: 400 })
  }

  if (path === '/api/v1/auth/login') {
    if (request.method !== 'POST') return methodNotAllowed()
    const body = await readJson<{ email?: unknown; password?: unknown; turnstileToken?: unknown }>(
      request,
    )
    const email = normalizeEmail(body?.email)
    if (!email || typeof body?.password !== 'string' || !body.password) return invalidInput()

    const turnstile = await verifyTurnstile(request, env, body?.turnstileToken, 'login')
    if (!turnstile.ok) {
      return json(
        { ok: false, error: turnstile.code },
        { status: turnstile.code === 'turnstile_unavailable' ? 503 : 400 },
      )
    }

    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?')
      .bind(email)
      .first<UserRow>()
    if (!user || !user.password_hash || user.status !== 'active') {
      return json({ ok: false, error: 'invalid_credentials' }, { status: 401 })
    }
    const valid = await verifyPassword(body.password, user.password_hash)
    if (!valid) return json({ ok: false, error: 'invalid_credentials' }, { status: 401 })

    const token = await createSession(env, user.id)
    return json(
      { ok: true, user: toPublicUser(user) },
      { headers: { 'Set-Cookie': sessionCookie(request, token, SESSION_TTL_MS / 1000) } },
    )
  }

  if (path === '/api/v1/auth/logout') {
    if (request.method !== 'POST') return methodNotAllowed()
    await deleteSession(request, env)
    return json({ ok: true }, { headers: { 'Set-Cookie': clearedSessionCookie(request) } })
  }

  if (path === '/api/v1/auth/resend-verification') {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    if (!user.email) return json({ ok: false, error: 'email_unavailable' }, { status: 400 })
    if (user.email_verified_at) return json({ ok: true, alreadyVerified: true })

    const lastSentAt = await lastVerificationEmailAt(env, user.id)
    if (lastSentAt) {
      const elapsed = Date.now() - Date.parse(lastSentAt)
      if (elapsed >= 0 && elapsed < VERIFICATION_COOLDOWN_MS) {
        const retryAfter = Math.ceil((VERIFICATION_COOLDOWN_MS - elapsed) / 1000)
        return json(
          { ok: false, error: 'verification_rate_limited', retryAfterSeconds: retryAfter },
          { status: 429, headers: { 'Retry-After': String(retryAfter) } },
        )
      }
    }

    if ((await verificationEmailsInLastHour(env, user.id)) >= VERIFICATION_HOURLY_LIMIT) {
      return json(
        { ok: false, error: 'verification_rate_limited', retryAfterSeconds: 3600 },
        { status: 429, headers: { 'Retry-After': '3600' } },
      )
    }

    const sent = await issueVerificationEmail(env, user)
    if (!sent) return json({ ok: false, error: 'email_send_failed' }, { status: 502 })
    return json({ ok: true })
  }

  if (path.startsWith('/api/v1/auth/bind/')) {
    return json({ ok: false, error: 'provider_not_configured' }, { status: 501 })
  }

  if (path === '/api/v1/me') {
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()

    if (request.method === 'GET') {
      return json({ ok: true, user: toPublicUser(user) })
    }

    if (request.method === 'PATCH') {
      const body = await readJson<{ displayName?: unknown; avatarUrl?: unknown }>(request)
      if (!body) return invalidInput()

      let displayName = user.display_name
      if (body.displayName !== undefined) {
        if (typeof body.displayName !== 'string') {
          return json({ ok: false, error: 'invalid_nickname' }, { status: 400 })
        }
        displayName = body.displayName.trim()
        const length = Array.from(displayName).length
        if (length < 1 || length > 10) {
          return json({ ok: false, error: 'invalid_nickname' }, { status: 400 })
        }
      }

      let avatarUrl = user.avatar_url
      if (body.avatarUrl !== undefined) {
        if (body.avatarUrl === null || body.avatarUrl === '') {
          avatarUrl = null
        } else if (typeof body.avatarUrl === 'string') {
          const value = body.avatarUrl.trim()
          if (value.length > 500) return invalidInput()
          if (value.startsWith('/api/v1/media/')) {
            avatarUrl = value
          } else {
            try {
              const parsed = new URL(value)
              if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return invalidInput()
            } catch {
              return invalidInput()
            }
            avatarUrl = value
          }
        } else {
          return invalidInput()
        }
      }

      await env.DB.prepare(
        'UPDATE users SET display_name = ?, avatar_url = ?, updated_at = ? WHERE id = ?',
      )
        .bind(displayName, avatarUrl, new Date().toISOString(), user.id)
        .run()
      const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
        .bind(user.id)
        .first<UserRow>()
      if (!updated) return json({ ok: false, error: 'not_found' }, { status: 404 })
      return json({ ok: true, user: toPublicUser(updated) })
    }

    return methodNotAllowed()
  }

  if (path === '/api/v1/me/identities' && request.method === 'GET') {
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const result = await env.DB.prepare(
      'SELECT provider, email, created_at FROM login_identities WHERE user_id = ? ORDER BY created_at ASC',
    )
      .bind(user.id)
      .all<IdentityRow>()
    return json({
      ok: true,
      items: (result.results ?? []).map((item) => ({
        provider: item.provider,
        email: item.email,
        createdAt: item.created_at,
      })),
    })
  }

  return null
}

async function handleAdmin(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname
  if (!path.startsWith('/api/v1/admin/')) return null

  const guard = await requireAdmin(request, env)
  if (guard instanceof Response) return guard

  if (path === '/api/v1/admin/overview' && request.method === 'GET') {
    const counts = await env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM events) AS events,
         (SELECT COUNT(*) FROM news_posts) AS news,
         (SELECT COUNT(*) FROM moment_entries WHERE status = 'published') AS moments,
         (SELECT COUNT(*) FROM moment_submissions WHERE status = 'pending') AS pendingMoments,
         (SELECT COUNT(*) FROM news_submissions WHERE status = 'pending') AS pendingNews,
         (SELECT COUNT(*) FROM event_submissions WHERE status = 'pending') AS pendingEvents,
         (SELECT COUNT(*) FROM users) AS users`,
    ).first<{
      events: number
      news: number
      moments: number
      pendingMoments: number
      pendingNews: number
      pendingEvents: number
      users: number
    }>()
    const trafficDays = recentShanghaiDates(7)
    const trafficResult = await env.DB.prepare(
      `SELECT day, SUM(views) AS views, COUNT(DISTINCT visitor_hash) AS visitors
         FROM site_traffic
        WHERE day >= ?
        GROUP BY day
        ORDER BY day ASC`,
    )
      .bind(trafficDays[0])
      .all<{ day: string; views: number; visitors: number }>()
    const todayTraffic = await env.DB.prepare(
      `SELECT COALESCE(SUM(views), 0) AS views, COUNT(DISTINCT visitor_hash) AS visitors
         FROM site_traffic
        WHERE day = ?`,
    )
      .bind(shanghaiDate())
      .first<{ views: number; visitors: number }>()
    const totalTraffic = await env.DB.prepare(
      `SELECT COALESCE(SUM(views), 0) AS views, COUNT(DISTINCT visitor_hash) AS visitors
         FROM site_traffic`,
    ).first<{ views: number; visitors: number }>()
    const trafficByDay = new Map((trafficResult.results ?? []).map((row) => [row.day, row]))
    const days = trafficDays.map((day) => ({
      date: day,
      views: trafficByDay.get(day)?.views ?? 0,
      visitors: trafficByDay.get(day)?.visitors ?? 0,
    }))
    return json({
      ok: true,
      counts: counts ?? {
        events: 0,
        news: 0,
        moments: 0,
        pendingMoments: 0,
        pendingNews: 0,
        pendingEvents: 0,
        users: 0,
      },
      traffic: {
        today: {
          date: shanghaiDate(),
          views: todayTraffic?.views ?? 0,
          visitors: todayTraffic?.visitors ?? 0,
        },
        days,
        total: {
          views: totalTraffic?.views ?? 0,
          visitors: totalTraffic?.visitors ?? 0,
        },
      },
    })
  }

  if (path === '/api/v1/admin/events') {
    if (request.method === 'GET') {
      const result = await env.DB.prepare(
        `SELECT * FROM events ORDER BY event_date DESC, created_at DESC`,
      ).all()
      const items = result.results ?? []
      return json({ ok: true, total: items.length, items })
    }
    if (request.method === 'POST') {
      const body = await readJson<Record<string, unknown>>(request)
      if (!body) return invalidInput()
      const title = cleanText(body.title, 120)
      const category = body.category === 'fan' ? 'fan' : body.category === 'official' ? 'official' : null
      const mode = body.mode === 'online' ? 'online' : body.mode === 'offline' ? 'offline' : null
      const eventDate = cleanText(body.eventDate, 10)
      const characterTag = resolveCharacterTag(body.characters)
      const coverUrl = cleanMediaUrl(body.coverUrl, env)
      if (!title || !category || !mode || !isIsoDate(eventDate) || !characterTag || coverUrl === null) {
        return invalidInput()
      }

      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const primaryLat =
        typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null
      const primaryLng =
        typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null
      await env.DB.prepare(
        `INSERT INTO events
           (id, title, description, category, mode, city, venue, lat, lng, event_date,
            start_time, end_time, timezone, host, attendees, published, created_at, updated_at,
            character_tag, author_id, cover_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          title,
          cleanText(body.description, 5000),
          category,
          mode,
          cleanText(body.city, 60) || null,
          cleanText(body.venue, 120) || null,
          primaryLat,
          primaryLng,
          eventDate,
          cleanText(body.startTime, 5),
          cleanText(body.endTime, 5),
          cleanText(body.timezone, 20) || 'CST',
          cleanText(body.host, 120),
          typeof body.attendees === 'number' && Number.isFinite(body.attendees) ? body.attendees : 0,
          now,
          now,
          characterTag,
          guard.user.id,
          coverUrl || null,
        )
        .run()
      if (primaryLat !== null && primaryLng !== null) {
        await env.DB.prepare(
          `INSERT INTO event_locations
             (id, event_id, name, lat, lng, sort_order, is_primary, created_at)
           VALUES (?, ?, ?, ?, ?, 0, 1, ?)`,
        )
          .bind(
            `loc-${id}`,
            id,
            cleanText(body.venue, 120) || cleanText(body.city, 60) || '活动地点',
            primaryLat,
            primaryLng,
            now,
          )
          .run()
      }
      const item = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(id).first()
      return json({ ok: true, item }, { status: 201 })
    }
    return methodNotAllowed()
  }

  const eventLocationsMatch = path.match(/^\/api\/v1\/admin\/events\/([^/]+)\/locations$/)
  if (eventLocationsMatch) {
    const eventId = decodeURIComponent(eventLocationsMatch[1])
    const event = await env.DB.prepare('SELECT id FROM events WHERE id = ?')
      .bind(eventId)
      .first<{ id: string }>()
    if (!event) return json({ ok: false, error: 'not_found' }, { status: 404 })

    if (request.method === 'GET') {
      const result = await env.DB.prepare(
        `SELECT id, name, lat, lng, sort_order AS sortOrder, is_primary AS isPrimary
           FROM event_locations
          WHERE event_id = ?
          ORDER BY sort_order ASC, created_at ASC`,
      )
        .bind(eventId)
        .all()
      return json({ ok: true, locations: result.results ?? [] })
    }

    if (request.method === 'PUT') {
      const payload = await readJson<{ locations?: unknown }>(request)
      if (!Array.isArray(payload?.locations) || payload.locations.length > 30) {
        return invalidInput()
      }
      const rawLocations = payload.locations
      const parsed: Array<{ name: string; lat: number; lng: number; isPrimary: boolean }> = []
      for (const item of rawLocations) {
        if (!item || typeof item !== 'object') return invalidInput()
        const value = item as Record<string, unknown>
        const name = cleanText(value.name, 60)
        const lat = value.lat
        const lng = value.lng
        if (
          !name ||
          typeof lat !== 'number' ||
          !Number.isFinite(lat) ||
          lat < -90 ||
          lat > 90 ||
          typeof lng !== 'number' ||
          !Number.isFinite(lng) ||
          lng < -180 ||
          lng > 180
        ) {
          return invalidInput()
        }
        parsed.push({ name, lat, lng, isPrimary: value.isPrimary === true })
      }
      const primaryIndex = Math.max(
        0,
        parsed.findIndex((location) => location.isPrimary),
      )
      const now = new Date().toISOString()
      const statements: D1PreparedStatement[] = [
        env.DB.prepare('DELETE FROM event_locations WHERE event_id = ?').bind(eventId),
      ]
      parsed.forEach((location, index) => {
        statements.push(
          env.DB.prepare(
            `INSERT INTO event_locations
               (id, event_id, name, lat, lng, sort_order, is_primary, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            `loc-${crypto.randomUUID()}`,
            eventId,
            location.name,
            location.lat,
            location.lng,
            index,
            index === primaryIndex ? 1 : 0,
            now,
          ),
        )
      })
      const primary = parsed[primaryIndex] ?? null
      statements.push(
        env.DB.prepare(
          'UPDATE events SET lat = ?, lng = ?, updated_at = ? WHERE id = ?',
        ).bind(primary?.lat ?? null, primary?.lng ?? null, now, eventId),
      )
      await env.DB.batch(statements)
      const result = await env.DB.prepare(
        `SELECT id, name, lat, lng, sort_order AS sortOrder, is_primary AS isPrimary
           FROM event_locations
          WHERE event_id = ?
          ORDER BY sort_order ASC, created_at ASC`,
      )
        .bind(eventId)
        .all()
      return json({ ok: true, locations: result.results ?? [] })
    }
    return methodNotAllowed()
  }

  const eventGroupMatch = path.match(/^\/api\/v1\/admin\/events\/([^/]+)\/group$/)
  if (eventGroupMatch) {
    const eventId = decodeURIComponent(eventGroupMatch[1])
    const event = await env.DB.prepare(
      'SELECT id, category, group_name, group_number, group_link FROM events WHERE id = ?',
    )
      .bind(eventId)
      .first<{
        id: string
        category: string
        group_name: string | null
        group_number: string | null
        group_link: string | null
      }>()
    if (!event) return json({ ok: false, error: 'not_found' }, { status: 404 })

    if (request.method === 'GET') {
      return json({
        ok: true,
        groupName: event.group_name ?? '',
        groupNumber: event.group_number ?? '',
        groupLink: event.group_link ?? '',
      })
    }

    if (request.method === 'PUT') {
      if (event.category !== 'fan') {
        return json({ ok: false, error: 'invalid_input' }, { status: 400 })
      }
      const body = await readJson<{
        groupName?: unknown
        groupNumber?: unknown
        groupLink?: unknown
      }>(request)
      if (!body) return invalidInput()
      const groupName = cleanText(body.groupName, 40)
      const groupNumber = cleanText(body.groupNumber, 12)
      const groupLink = cleanText(body.groupLink, 500)
      if (groupName || groupNumber || groupLink) {
        if (!groupName || !/^\d{5,12}$/.test(groupNumber)) return invalidInput()
        if (groupLink && !isValidGroupLink(groupLink)) return invalidInput()
      }
      await env.DB.prepare(
        `UPDATE events
            SET group_name = ?, group_number = ?, group_link = ?, updated_at = ?
          WHERE id = ?`,
      )
        .bind(groupName || null, groupNumber || null, groupLink || null, new Date().toISOString(), eventId)
        .run()
      return json({ ok: true, groupName, groupNumber, groupLink })
    }
    return methodNotAllowed()
  }

  if (path === '/api/v1/admin/news') {
    if (request.method === 'GET') {
      const result = await env.DB.prepare(
        'SELECT * FROM news_posts ORDER BY created_at DESC',
      ).all()
      const items = result.results ?? []
      return json({ ok: true, total: items.length, items })
    }
    if (request.method === 'POST') {
      const body = await readJson<Record<string, unknown>>(request)
      if (!body) return invalidInput()
      const section = body.section === 'community' ? 'community' : body.section === 'activity' ? 'activity' : null
      const title = cleanText(body.title, 160)
      const characterTag = resolveCharacterTag(body.characters)
      const coverUrl = cleanMediaUrl(body.coverUrl, env)
      const images = cleanMediaUrls(body.images, env, 9)
      if (!section || !title || !characterTag || coverUrl === null || images === null) return invalidInput()

      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      await env.DB.prepare(
        `INSERT INTO news_posts
           (id, section, category, title, excerpt, body, source, official, pinned, status, published_at, created_at, updated_at, character_tag, author_id, cover_url, images)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          section,
          cleanText(body.category, 40) || '资讯',
          title,
          cleanText(body.excerpt, 300),
          cleanText(body.body, 20000),
          cleanText(body.source, 120) || '联合观测站',
          body.official ? 1 : 0,
          body.pinned ? 1 : 0,
          cleanText(body.publishedAt, 40) || now,
          now,
          now,
          characterTag,
          guard.user.id,
          coverUrl || null,
          JSON.stringify(images),
        )
        .run()
      const item = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ?').bind(id).first()
      return json({ ok: true, item }, { status: 201 })
    }
    return methodNotAllowed()
  }

  if (path === '/api/v1/admin/submissions' && request.method === 'GET') {
    const momentResult = await env.DB.prepare(
      `SELECT ms.id, ms.user_id, ms.event_id, ms.title, ms.body, ms.tag, ms.anonymous, ms.status,
              ms.protagonist_user_id, ms.protagonist_name, ms.protagonists, ms.image_url,
              ms.created_at, e.title AS eventTitle, u.display_name AS userName
         FROM moment_submissions ms
         JOIN events e ON e.id = ms.event_id
         JOIN users u ON u.id = ms.user_id
        WHERE ms.status = 'pending'
        ORDER BY ms.created_at ASC`,
    ).all()
    const newsResult = await env.DB.prepare(
      `SELECT ns.id, ns.user_id, ns.category, ns.title, ns.body, ns.status, ns.character_tag,
              ns.cover_url, ns.images, ns.created_at, u.display_name AS userName
         FROM news_submissions ns
         JOIN users u ON u.id = ns.user_id
        WHERE ns.status = 'pending'
        ORDER BY ns.created_at ASC`,
    ).all()
    const eventResult = await env.DB.prepare(
      `SELECT es.*, u.display_name AS userName
         FROM event_submissions es
         JOIN users u ON u.id = es.user_id
        WHERE es.status = 'pending'
        ORDER BY es.created_at ASC`,
    ).all()
    return json({
      ok: true,
      moment: momentResult.results ?? [],
      news: newsResult.results ?? [],
      event: eventResult.results ?? [],
    })
  }

  const reviewMatch = path.match(/^\/api\/v1\/admin\/submissions\/(moment|news|event)\/([^/]+)\/review$/)
  if (reviewMatch && request.method === 'POST') {
    const kind = reviewMatch[1]
    const id = decodeURIComponent(reviewMatch[2])
    const body = await readJson<{ action?: unknown; note?: unknown }>(request)
    const action = body?.action === 'approve' ? 'approve' : body?.action === 'reject' ? 'reject' : null
    if (!action) return invalidInput()
    const note = cleanText(body?.note, 500) || null
    const reviewerId = guard.user.id
    const now = new Date().toISOString()

    if (kind === 'moment') {
      const submission = await env.DB.prepare(
        'SELECT * FROM moment_submissions WHERE id = ?',
      )
        .bind(id)
        .first<{
          id: string
          user_id: string
          event_id: string
          title: string
          body: string
          tag: string
          anonymous: number
          status: string
          protagonist_user_id: string | null
          protagonist_name: string
          protagonists: string
          image_url: string | null
        }>()
      if (!submission) return json({ ok: false, error: 'not_found' }, { status: 404 })
      if (submission.status !== 'pending') return json({ ok: false, error: 'already_reviewed' }, { status: 409 })

      if (action === 'approve') {
        let submittedProtagonists: Array<{ userId: string | null; name: string }> = []
        try {
          const parsed = JSON.parse(submission.protagonists || '[]')
          if (Array.isArray(parsed)) {
            submittedProtagonists = parsed
              .map((item) => {
                const record = (item ?? {}) as { userId?: unknown; name?: unknown }
                return {
                  userId: typeof record.userId === 'string' && record.userId ? record.userId : null,
                  name: typeof record.name === 'string' ? record.name.trim() : '',
                }
              })
              .filter((item) => item.userId || item.name)
          }
        } catch {
          submittedProtagonists = []
        }
        if (
          submittedProtagonists.length === 0 &&
          (submission.protagonist_user_id || submission.protagonist_name)
        ) {
          submittedProtagonists = [
            {
              userId: submission.protagonist_user_id,
              name: submission.protagonist_name,
            },
          ]
        }
        const entryId = crypto.randomUUID()
        const statements = [
          env.DB.prepare(
            `INSERT INTO moment_entries
               (id, event_id, author_id, title, detail, protagonist, protagonist_note, protagonist_user_id, tag, score, status, created_at, updated_at, image_url)
             VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 0, 'published', ?, ?, ?)`,
          ).bind(
            entryId,
            submission.event_id,
            submission.anonymous ? null : submission.user_id,
            submission.title,
            submission.body || submission.title,
            submittedProtagonists[0]?.name ?? '',
            submittedProtagonists[0]?.userId ?? null,
            submission.tag,
            now,
            now,
            submission.image_url,
          ),
        ]
        for (const protagonist of submittedProtagonists) {
          if (!protagonist.name && protagonist.userId) {
            const target = await env.DB.prepare(
              'SELECT display_name FROM users WHERE id = ?',
            )
              .bind(protagonist.userId)
              .first<{ display_name: string }>()
            protagonist.name = target?.display_name ?? ''
          }
          statements.push(
            env.DB.prepare(
              `INSERT OR IGNORE INTO moment_protagonists (entry_id, user_id, name, created_at)
               VALUES (?, ?, ?, ?)`,
            ).bind(entryId, protagonist.userId, protagonist.name, now),
          )
        }
        statements.push(
          env.DB.prepare(
            `UPDATE moment_submissions SET status = 'approved', reviewed_at = ?, reviewed_by = ?, review_note = ?
              WHERE id = ? AND status = 'pending'`,
          ).bind(now, reviewerId, note, id),
        )
        await env.DB.batch(statements)
      } else {
        await env.DB.prepare(
          `UPDATE moment_submissions SET status = 'rejected', reviewed_at = ?, reviewed_by = ?, review_note = ?
            WHERE id = ? AND status = 'pending'`,
        )
          .bind(now, reviewerId, note, id)
          .run()
      }
      return json({ ok: true })
    }

    if (kind === 'event') {
      const submission = await env.DB.prepare('SELECT * FROM event_submissions WHERE id = ?')
        .bind(id)
        .first<{
          id: string
          user_id: string
          title: string
          description: string
          category: string
          mode: string
          city: string | null
          venue: string | null
          lat: number | null
          lng: number | null
          event_date: string
          start_time: string
          end_time: string
          host: string
          group_name: string | null
          group_number: string | null
          group_link: string | null
          character_tag: string
          cover_url: string | null
          status: string
        }>()
      if (!submission) return json({ ok: false, error: 'not_found' }, { status: 404 })
      if (submission.status !== 'pending') {
        return json({ ok: false, error: 'already_reviewed' }, { status: 409 })
      }

      if (action === 'approve') {
        const eventId = crypto.randomUUID()
        const statements = [
          env.DB.prepare(
            `INSERT INTO events
               (id, title, description, category, mode, city, venue, lat, lng,
                event_date, start_time, end_time, timezone, host, attendees,
                published, created_at, updated_at, group_name, group_number, group_link, character_tag,
                author_id, cover_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CST', ?, 0, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).bind(
            eventId,
            submission.title,
            submission.description,
            submission.category,
            submission.mode,
            submission.city,
            submission.venue,
            submission.lat,
            submission.lng,
            submission.event_date,
            submission.start_time,
            submission.end_time,
            submission.host,
            now,
            now,
            submission.group_name,
            submission.group_number,
            submission.group_link,
            submission.character_tag,
            submission.user_id,
            submission.cover_url,
          ),
        ]
        if (
          typeof submission.lat === 'number' &&
          typeof submission.lng === 'number' &&
          Number.isFinite(submission.lat) &&
          Number.isFinite(submission.lng)
        ) {
          statements.push(
            env.DB.prepare(
              `INSERT INTO event_locations
                 (id, event_id, name, lat, lng, sort_order, is_primary, created_at)
               VALUES (?, ?, ?, ?, ?, 0, 1, ?)`,
            ).bind(
              `loc-${eventId}`,
              eventId,
              submission.venue || submission.city || '活动地点',
              submission.lat,
              submission.lng,
              now,
            ),
          )
        }
        statements.push(
          env.DB.prepare(
            `UPDATE event_submissions SET status = 'approved', reviewed_at = ?, reviewed_by = ?, review_note = ?
              WHERE id = ? AND status = 'pending'`,
          ).bind(now, reviewerId, note, id),
        )
        await env.DB.batch(statements)
      } else {
        await env.DB.prepare(
          `UPDATE event_submissions SET status = 'rejected', reviewed_at = ?, reviewed_by = ?, review_note = ?
            WHERE id = ? AND status = 'pending'`,
        )
          .bind(now, reviewerId, note, id)
          .run()
      }
      return json({ ok: true })
    }

    const submission = await env.DB.prepare('SELECT * FROM news_submissions WHERE id = ?')
      .bind(id)
      .first<{
        id: string
        user_id: string
        category: string
        title: string
        body: string
        status: string
        character_tag: string
        cover_url: string | null
        images: string
      }>()
    if (!submission) return json({ ok: false, error: 'not_found' }, { status: 404 })
    if (submission.status !== 'pending') return json({ ok: false, error: 'already_reviewed' }, { status: 409 })

    if (action === 'approve') {
      let images = '[]'
      try {
        const parsed = JSON.parse(submission.images || '[]')
        if (Array.isArray(parsed)) images = JSON.stringify(parsed.filter((item) => typeof item === 'string'))
      } catch {
        images = '[]'
      }
      let coverUrl = submission.cover_url
      try {
        const parsed = JSON.parse(images) as string[]
        if (!coverUrl && parsed.length > 0) coverUrl = parsed[0]
      } catch {
        // keep stored empty value
      }
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO news_posts
             (id, section, category, title, excerpt, body, source, official, pinned, status, published_at, created_at, updated_at, character_tag, author_id, cover_url, images)
           VALUES (?, 'community', ?, ?, ?, ?, '社区投稿', 0, 0, 'published', ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          crypto.randomUUID(),
          submission.category,
          submission.title,
          submission.body.slice(0, 120),
          submission.body,
          now,
          now,
          now,
          submission.character_tag,
          submission.user_id,
          coverUrl,
          images,
        ),
        env.DB.prepare(
          `UPDATE news_submissions SET status = 'approved', reviewed_at = ?, reviewed_by = ?, review_note = ?
            WHERE id = ? AND status = 'pending'`,
        ).bind(now, reviewerId, note, id),
      ])
    } else {
      await env.DB.prepare(
        `UPDATE news_submissions SET status = 'rejected', reviewed_at = ?, reviewed_by = ?, review_note = ?
          WHERE id = ? AND status = 'pending'`,
      )
        .bind(now, reviewerId, note, id)
        .run()
    }
    return json({ ok: true })
  }

  if (path === '/api/v1/admin/ingest' && request.method === 'GET') {
    const result = await env.DB.prepare(
      `SELECT id, source_id, external_id, kind, source_name, source_url, title, summary, body,
              original_title, published_at, category, character_tag, payload, status,
              result_id, error, fetched_at, reviewed_at, reviewed_by, created_at, updated_at
         FROM ingest_items
        WHERE status = 'pending'
        ORDER BY CASE kind WHEN 'event' THEN 0 ELSE 1 END, published_at DESC, created_at DESC`,
    ).all()
    const items = result.results ?? []
    return json({ ok: true, total: items.length, items })
  }

  const ingestReviewMatch = path.match(/^\/api\/v1\/admin\/ingest\/([^/]+)\/review$/)
  if (ingestReviewMatch) {
    if (request.method !== 'POST') return methodNotAllowed()
    const id = decodeURIComponent(ingestReviewMatch[1])
    const body = await readJson<{ action?: unknown }>(request)
    const action = body?.action === 'approve' ? 'approve' : body?.action === 'reject' ? 'reject' : null
    if (!action) return invalidInput()

    const item = await env.DB.prepare('SELECT * FROM ingest_items WHERE id = ?')
      .bind(id)
      .first<{
        id: string
        kind: 'news' | 'event'
        source_name: string
        source_url: string
        title: string
        summary: string
        body: string
        published_at: string | null
        category: string | null
        character_tag: string
        payload: string
        status: string
      }>()
    if (!item) return json({ ok: false, error: 'not_found' }, { status: 404 })
    if (item.status !== 'pending') return json({ ok: false, error: 'already_reviewed' }, { status: 409 })

    const now = new Date().toISOString()
    if (action === 'reject') {
      await env.DB.prepare(
        `UPDATE ingest_items
            SET status = 'rejected', reviewed_at = ?, reviewed_by = ?, updated_at = ?
          WHERE id = ? AND status = 'pending'`,
      )
        .bind(now, guard.user.id, now, id)
        .run()
      return json({ ok: true })
    }

    let payload: Record<string, unknown> = {}
    try {
      const parsed = JSON.parse(item.payload)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>
      }
    } catch {
      return json({ ok: false, error: 'invalid_ingest_payload' }, { status: 400 })
    }
    const resultId = crypto.randomUUID()

    if (item.kind === 'news') {
      if (!item.title.trim()) return json({ ok: false, error: 'invalid_ingest_payload' }, { status: 400 })
      await env.DB.prepare(
        `INSERT INTO news_posts
           (id, section, category, title, excerpt, body, source, official, pinned, status,
            published_at, created_at, updated_at, character_tag, author_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, 'published', ?, ?, ?, ?, ?)`,
      )
        .bind(
          resultId,
          payload.section === 'community' ? 'community' : 'activity',
          cleanText(payload.category, 40) || '官方动态',
          item.title,
          item.summary || item.body.slice(0, 120),
          item.body,
          item.source_name,
          item.published_at || now,
          now,
          now,
          CHARACTERS.includes(item.character_tag) ? item.character_tag : '综合',
          guard.user.id,
        )
        .run()
    } else {
      const title = cleanText(payload.title, 200)
      const eventDate = cleanText(payload.eventDate, 10)
      const mode = payload.mode === 'online' ? 'online' : 'offline'
      const category = payload.category === 'fan' ? 'fan' : 'official'
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
        return json({ ok: false, error: 'invalid_ingest_payload' }, { status: 400 })
      }
      const characterTag =
        typeof payload.characterTag === 'string' && CHARACTERS.includes(payload.characterTag)
          ? payload.characterTag
          : '综合'
      await env.DB.prepare(
        `INSERT INTO events
           (id, title, description, category, mode, city, venue, lat, lng, event_date,
            start_time, end_time, timezone, host, attendees, published, created_at, updated_at,
            character_tag, author_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`,
      )
        .bind(
          resultId,
          title,
          cleanText(payload.description, 5000) || item.summary || item.body,
          category,
          mode,
          cleanText(payload.city, 60) || null,
          cleanText(payload.venue, 120) || null,
          eventDate,
          cleanText(payload.startTime, 5),
          cleanText(payload.endTime, 5),
          cleanText(payload.timezone, 20) || 'JST',
          cleanText(payload.host, 120) || 'KAMITSUBAKI STUDIO',
          now,
          now,
          characterTag,
          guard.user.id,
        )
        .run()
    }

    await env.DB.prepare(
      `UPDATE ingest_items
          SET status = 'approved', result_id = ?, reviewed_at = ?, reviewed_by = ?, updated_at = ?
        WHERE id = ? AND status = 'pending'`,
    )
      .bind(resultId, now, guard.user.id, now, id)
      .run()
    return json({ ok: true, kind: item.kind, resultId })
  }

  const xAccountMatch = path.match(/^\/api\/v1\/admin\/x-accounts(?:\/([^/]+))?$/)
  if (xAccountMatch) {
    const rawUsername = xAccountMatch[1]
    if (!rawUsername) {
      if (request.method === 'GET') {
        const q = cleanText(url.searchParams.get('q') || '', 60).toLowerCase()
        const select = `SELECT username, display_name AS displayName, enabled,
                               created_at AS createdAt, updated_at AS updatedAt
                          FROM x_ingest_accounts`
        const statement = q
          ? env.DB.prepare(
              `${select} WHERE lower(username) LIKE ? OR lower(display_name) LIKE ?
               ORDER BY enabled DESC, username ASC`,
            ).bind(`%${q}%`, `%${q}%`)
          : env.DB.prepare(`${select} ORDER BY enabled DESC, username ASC`)
        const result = await statement.all<{
          username: string
          displayName: string
          enabled: number
          createdAt: string
          updatedAt: string
        }>()
        return json({
          ok: true,
          items: (result.results ?? []).map((row) => ({
            ...row,
            enabled: Boolean(row.enabled),
          })),
        })
      }
      if (request.method === 'POST') {
        const body = await readJson<{
          username?: unknown
          displayName?: unknown
          enabled?: unknown
        }>(request)
        if (!body) return invalidInput()
        const username = normalizeXUsername(body.username)
        if (!X_USERNAME_PATTERN.test(username)) return invalidInput()
        const displayName = cleanText(body.displayName, 60)
        const enabled = body.enabled === false ? 0 : 1
        const now = new Date().toISOString()
        const result = await env.DB.prepare(
          `INSERT OR IGNORE INTO x_ingest_accounts
             (username, display_name, enabled, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
          .bind(username, displayName, enabled, now, now)
          .run()
        const changes = (result.meta as { changes?: number } | undefined)?.changes ?? 0
        if (changes === 0) return json({ ok: false, error: 'already_exists' }, { status: 409 })
        return json({
          ok: true,
          item: { username, displayName, enabled: Boolean(enabled) },
        })
      }
      return methodNotAllowed()
    }

    const username = normalizeXUsername(decodeURIComponent(rawUsername))
    if (!X_USERNAME_PATTERN.test(username)) return invalidInput()
    const existing = await env.DB.prepare(
      `SELECT username, display_name AS displayName, enabled,
              created_at AS createdAt, updated_at AS updatedAt
         FROM x_ingest_accounts
        WHERE username = ?`,
    )
      .bind(username)
      .first<{
        username: string
        displayName: string
        enabled: number
        createdAt: string
        updatedAt: string
      }>()
    if (!existing) return json({ ok: false, error: 'not_found' }, { status: 404 })

    if (request.method === 'PATCH') {
      const body = await readJson<{ enabled?: unknown; displayName?: unknown }>(request)
      if (!body) return invalidInput()
      const nextEnabled =
        typeof body.enabled === 'boolean' ? (body.enabled ? 1 : 0) : existing.enabled
      const nextDisplayName =
        body.displayName !== undefined ? cleanText(body.displayName, 60) : existing.displayName
      await env.DB.prepare(
        `UPDATE x_ingest_accounts
            SET display_name = ?, enabled = ?, updated_at = ?
          WHERE username = ?`,
      )
        .bind(nextDisplayName, nextEnabled, new Date().toISOString(), username)
        .run()
      return json({
        ok: true,
        item: {
          username,
          displayName: nextDisplayName,
          enabled: Boolean(nextEnabled),
        },
      })
    }

    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM x_ingest_accounts WHERE username = ?').bind(username).run()
      return json({ ok: true })
    }

    return methodNotAllowed()
  }

  if (path === '/api/v1/admin/users' && request.method === 'GET') {
    if (guard.user.role !== 'admin') return forbidden()
    const result = await env.DB.prepare(
      `SELECT id, display_name, email, role, status, created_at
         FROM users
        ORDER BY created_at ASC`,
    ).all<{
      id: string
      display_name: string
      email: string | null
      role: string
      status: string
      created_at: string
    }>()
    return json({
      ok: true,
      items: (result.results ?? []).map((row) => ({
        uid: `#${row.id}`,
        displayName: row.display_name,
        email: row.email,
        role: row.role,
        status: row.status,
        createdAt: row.created_at,
      })),
    })
  }

  const userMatch = path.match(/^\/api\/v1\/admin\/users\/([^/]+)$/)
  if (userMatch && request.method === 'PATCH') {
    if (guard.user.role !== 'admin') return forbidden()
    const targetId = decodeURIComponent(userMatch[1])
    const body = await readJson<{ role?: unknown; status?: unknown }>(request)
    if (!body) return invalidInput()
    const role = body.role === undefined ? undefined : body.role
    const status = body.status === undefined ? undefined : body.status
    if (role !== undefined && role !== 'user' && role !== 'moderator' && role !== 'admin') return invalidInput()
    if (status !== undefined && status !== 'active' && status !== 'suspended') return invalidInput()
    if (role === undefined && status === undefined) return invalidInput()
    if (targetId === guard.user.id && (role === 'user' || role === 'moderator' || status === 'suspended')) {
      return json({ ok: false, error: 'cannot_demote_self' }, { status: 409 })
    }
    const current = await env.DB.prepare('SELECT id, role, status FROM users WHERE id = ?')
      .bind(targetId)
      .first<{ id: string; role: string; status: string }>()
    if (!current) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const now = new Date().toISOString()
    await env.DB.prepare('UPDATE users SET role = ?, status = ?, updated_at = ? WHERE id = ?')
      .bind(role ?? current.role, status ?? current.status, now, targetId)
      .run()
    return json({ ok: true, uid: `#${targetId}`, role: role ?? current.role, status: status ?? current.status })
  }

  return json({ ok: false, error: 'not_found' }, { status: 404 })
}

async function handleReadApi(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (request.method !== 'GET') return null

  const eventMatch = url.pathname.match(/^\/api\/v1\/events\/([^/]+)$/)
  if (eventMatch) {
    const id = decodeURIComponent(eventMatch[1])
    const item = await env.DB.prepare(
      `SELECT id, title, description, category, mode, city, venue, lat, lng, event_date,
              start_time, end_time, timezone, host, attendees,
              group_name, group_number, group_link, character_tag, author_id, cover_url, created_at, updated_at
         FROM events
        WHERE id = ? AND published = 1`,
    )
      .bind(id)
      .first()
    if (!item) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const eventRecord = item as Record<string, unknown>
    const locationsResult = await env.DB.prepare(
      `SELECT id, name, lat, lng, sort_order AS sortOrder, is_primary AS isPrimary
         FROM event_locations
        WHERE event_id = ?
        ORDER BY sort_order ASC, created_at ASC`,
    )
      .bind(id)
      .all()
    const locations = (locationsResult.results ?? []).map((row) => {
      const value = row as Record<string, unknown>
      return {
        id: value.id,
        name: value.name,
        lat: value.lat,
        lng: value.lng,
        sortOrder: value.sortOrder,
        isPrimary: Boolean(value.isPrimary),
      }
    })
    if (
      locations.length === 0 &&
      typeof eventRecord.lat === 'number' &&
      typeof eventRecord.lng === 'number' &&
      Number.isFinite(eventRecord.lat) &&
      Number.isFinite(eventRecord.lng)
    ) {
      locations.push({
        id: 'primary',
        name: String(eventRecord.venue || eventRecord.city || '活动地点'),
        lat: eventRecord.lat,
        lng: eventRecord.lng,
        sortOrder: 0,
        isPrimary: true,
      })
    }
    const hallResult = await env.DB.prepare(
      `SELECT m.id, m.title, m.tag, m.created_at AS createdAt,
              e.title AS eventTitle, e.event_date AS eventDate,
              (SELECT COUNT(*) FROM ratings r WHERE r.entry_id = m.id) AS ratingCount,
              (SELECT AVG(r.stars) FROM ratings r WHERE r.entry_id = m.id) AS ratingAverage,
              (SELECT COUNT(*) FROM emoji_reactions er WHERE er.entry_id = m.id) AS reactionCount,
              (SELECT COUNT(*) FROM comments c WHERE c.entry_id = m.id AND c.status = 'published') AS commentCount
         FROM moment_entries m
         JOIN events e ON e.id = m.event_id
        WHERE m.event_id = ? AND m.status = 'published'
        ORDER BY m.created_at DESC`,
    )
      .bind(id)
      .all()
    const hall = (hallResult.results ?? [])
      .map((row) => {
        const value = row as Record<string, unknown>
        const ratingCount = Number(value.ratingCount ?? 0)
        const ratingAverage =
          typeof value.ratingAverage === 'number' ? value.ratingAverage : null
        const reactionCount = Number(value.reactionCount ?? 0)
        const commentCount = Number(value.commentCount ?? 0)
        return {
          id: value.id,
          title: value.title,
          tag: value.tag,
          eventTitle: value.eventTitle,
          eventDate: value.eventDate,
          createdAt: String(value.createdAt ?? ''),
          score: computeDeityScore({
            ratingAverage,
            ratingCount,
            reactionCount,
            commentCount,
          }),
        }
      })
      .sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3)
      .map(({ createdAt: _createdAt, ...entry }) => entry)
    const viewer = await getSessionUser(request, env)
    const checkin = viewer
      ? await env.DB.prepare('SELECT 1 AS present FROM event_checkins WHERE event_id = ? AND user_id = ?')
          .bind(id, viewer.id)
          .first<{ present: number }>()
      : null
    return json({
      ok: true,
      item,
      hall,
      locations,
      checkedIn: Boolean(checkin?.present),
      canManage: canManageContent(
        viewer,
        typeof eventRecord.author_id === 'string' ? eventRecord.author_id : null,
      ),
    })
  }

  if (url.pathname === '/api/v1/events') {
    const result = await env.DB.prepare(
      `SELECT id, title, description, category, mode, city, venue, lat, lng, event_date,
              start_time, end_time, timezone, host, attendees, character_tag, cover_url
         FROM events
        WHERE published = 1
        ORDER BY event_date ASC, start_time ASC`,
    ).all()
    const items = result.results ?? []
    return json({ ok: true, total: items.length, items })
  }

  const newsMatch = url.pathname.match(/^\/api\/v1\/news\/([^/]+)$/)
  if (newsMatch) {
    const id = decodeURIComponent(newsMatch[1])
    const item = await env.DB.prepare(
      `SELECT n.*, u.display_name AS authorDisplayName, u.avatar_url AS authorAvatarUrl
         FROM news_posts n
         LEFT JOIN users u ON u.id = n.author_id
        WHERE n.id = ? AND n.status = 'published'`,
    )
      .bind(id)
      .first()
    if (!item) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const viewer = await getSessionUser(request, env)
    const newsRecord = item as Record<string, unknown>
    return json({
      ok: true,
      item,
      canManage: canManageContent(
        viewer,
        typeof newsRecord.author_id === 'string' ? newsRecord.author_id : null,
      ),
    })
  }

  if (url.pathname === '/api/v1/news') {
    const section = url.searchParams.get('section') === 'community' ? 'community' : 'activity'
    const result = await env.DB.prepare(
      `SELECT id, section, category, title, excerpt, source, official, pinned, published_at, character_tag, cover_url
         FROM news_posts
        WHERE status = 'published' AND section = ?
        ORDER BY pinned DESC, published_at DESC
        LIMIT 50`,
    )
      .bind(section)
      .all()
    const items = result.results ?? []
    return json({ ok: true, section, total: items.length, items })
  }

  const hallMatch = url.pathname.match(/^\/api\/v1\/hall\/([^/]+)$/)
  if (hallMatch) {
    const id = decodeURIComponent(hallMatch[1])
    const item = await env.DB.prepare(
      `SELECT m.id, m.event_id AS eventId, m.title, m.detail, m.tag, m.score,
              m.protagonist, m.protagonist_note AS protagonistNote,
              m.protagonist_user_id AS protagonistUserId, m.author_id AS authorId,
              m.image_url AS imageUrl,
              pu.id AS protagonistUid, pu.display_name AS protagonistDisplayName,
              m.created_at AS createdAt,
              e.title AS eventTitle, e.event_date AS eventDate, e.mode AS eventMode,
              e.city AS eventCity, e.venue AS eventVenue, e.category AS eventCategory,
              e.description AS eventDescription, e.lat AS eventLat, e.lng AS eventLng
         FROM moment_entries m
         JOIN events e ON e.id = m.event_id
         LEFT JOIN users pu ON pu.id = m.protagonist_user_id
        WHERE m.id = ? AND m.status = 'published'`,
    )
      .bind(id)
      .first<Record<string, unknown>>()
    if (!item) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const protagonists = await loadProtagonists(env, id)
    const viewer = await getSessionUser(request, env)
    const [commentsResult, ratingAggregate, emojiCountsResult, myEmojiResult] = await Promise.all([
      env.DB.prepare(
        `SELECT c.id, c.body, c.created_at AS createdAt,
                COALESCE(u.display_name, '观测者') AS userName,
                COALESCE(u.id, c.user_id) AS userUid
           FROM comments c
           LEFT JOIN users u ON u.id = c.user_id
          WHERE c.entry_id = ? AND c.status = 'published'
          ORDER BY c.created_at DESC, c.id DESC`,
      )
        .bind(id)
        .all(),
      env.DB.prepare(
        'SELECT COUNT(*) AS count, AVG(stars) AS average FROM ratings WHERE entry_id = ?',
      )
        .bind(id)
        .first<{ count: number; average: number | null }>(),
      env.DB.prepare(
        'SELECT emoji, COUNT(*) AS count FROM emoji_reactions WHERE entry_id = ? GROUP BY emoji',
      )
        .bind(id)
        .all<{ emoji: string; count: number }>(),
      viewer
        ? env.DB.prepare('SELECT emoji FROM emoji_reactions WHERE entry_id = ? AND user_id = ?')
            .bind(id, viewer.id)
            .all<{ emoji: string }>()
        : Promise.resolve({ results: [] as Array<{ emoji: string }> }),
    ])
    const myRating = viewer
      ? await env.DB.prepare('SELECT stars FROM ratings WHERE entry_id = ? AND user_id = ?')
          .bind(id, viewer.id)
          .first<{ stars: number }>()
      : null
    const emojiCounts: Record<string, number> = {}
    for (const row of emojiCountsResult.results ?? []) {
      emojiCounts[row.emoji] = row.count
    }
    const reactionCount = Object.values(emojiCounts).reduce((sum, count) => sum + count, 0)
    const commentCount = commentsResult.results?.length ?? 0
    const ratingCount = ratingAggregate?.count ?? 0
    const ratingAverage = ratingAggregate?.average ?? null
    return json({
      ok: true,
      item: {
        ...item,
        protagonists,
        score: computeDeityScore({
          ratingAverage,
          ratingCount,
          reactionCount,
          commentCount,
        }),
      },
      comments: commentsResult.results ?? [],
      emojiCounts,
      topEmojis: pickTopEmojis(emojiCounts),
      myEmojis: (myEmojiResult.results ?? []).map((row) => row.emoji),
      myRating: myRating?.stars ?? null,
      viewer: viewer
        ? { id: viewer.id, uid: `#${viewer.id}`, displayName: viewer.display_name }
        : null,
      canManage: canManageContent(
        viewer,
        typeof item.authorId === 'string' ? item.authorId : null,
      ),
      ratingCount,
      ratingAverage,
      reactionCount,
      commentCount,
      emojiOptions: [...EMOJI_OPTIONS],
      defaultEmojis: [...DEFAULT_EMOJIS],
    })
  }

  if (url.pathname === '/api/v1/hall') {
    const viewer = await getSessionUser(request, env)
    const [result, emojiResult, myEmojiResult] = await Promise.all([
      env.DB.prepare(
        `SELECT m.id, m.event_id AS eventId, m.title, m.tag,
                m.protagonist, m.protagonist_note AS protagonistNote,
                m.image_url AS imageUrl,
                (SELECT mp.name FROM moment_protagonists mp
                  WHERE mp.entry_id = m.id ORDER BY mp.id ASC LIMIT 1) AS firstProtagonist,
                (SELECT COUNT(*) FROM moment_protagonists mp
                  WHERE mp.entry_id = m.id) AS protagonistCount,
                m.created_at AS createdAt,
                e.title AS eventTitle, e.event_date AS eventDate,
                (SELECT COUNT(*) FROM ratings r WHERE r.entry_id = m.id) AS ratingCount,
                (SELECT AVG(r.stars) FROM ratings r WHERE r.entry_id = m.id) AS ratingAverage,
                (SELECT COUNT(*) FROM emoji_reactions er WHERE er.entry_id = m.id) AS reactionCount,
                (SELECT COUNT(*) FROM comments c WHERE c.entry_id = m.id AND c.status = 'published') AS commentCount
           FROM moment_entries m
           JOIN events e ON e.id = m.event_id
          WHERE m.status = 'published'
          ORDER BY m.created_at DESC
          LIMIT 500`,
      ).all(),
      env.DB.prepare(
        `SELECT entry_id AS entryId, emoji, COUNT(*) AS count
           FROM emoji_reactions
          GROUP BY entry_id, emoji`,
      ).all<{ entryId: string; emoji: string; count: number }>(),
      viewer
        ? env.DB.prepare(
            'SELECT entry_id AS entryId, emoji FROM emoji_reactions WHERE user_id = ?',
          )
            .bind(viewer.id)
            .all<{ entryId: string; emoji: string }>()
        : Promise.resolve({ results: [] as Array<{ entryId: string; emoji: string }> }),
    ])

    const emojiCountsByEntry = new Map<string, Record<string, number>>()
    for (const row of emojiResult.results ?? []) {
      const counts = emojiCountsByEntry.get(row.entryId) ?? {}
      counts[row.emoji] = row.count
      emojiCountsByEntry.set(row.entryId, counts)
    }
    const myEmojisByEntry = new Map<string, string[]>()
    for (const row of myEmojiResult.results ?? []) {
      const emojis = myEmojisByEntry.get(row.entryId) ?? []
      emojis.push(row.emoji)
      myEmojisByEntry.set(row.entryId, emojis)
    }

    const items = (result.results ?? []).map((row) => {
      const value = row as Record<string, unknown>
      const id = String(value.id ?? '')
      const emojiCounts = emojiCountsByEntry.get(id) ?? {}
      const ratingCount = Number(value.ratingCount ?? 0)
      const ratingAverage =
        typeof value.ratingAverage === 'number' ? value.ratingAverage : null
      const reactionCount = Number(value.reactionCount ?? 0)
      const commentCount = Number(value.commentCount ?? 0)
      const firstProtagonist =
        typeof value.firstProtagonist === 'string' && value.firstProtagonist
          ? value.firstProtagonist
          : typeof value.protagonist === 'string'
            ? value.protagonist
            : ''
      const protagonistCount = Number(value.protagonistCount ?? 0)
      return {
        id,
        eventId: value.eventId,
        title: value.title,
        tag: value.tag,
        protagonist: firstProtagonist,
        protagonistCount: protagonistCount || (firstProtagonist ? 1 : 0),
        protagonistNote: value.protagonistNote,
        eventTitle: value.eventTitle,
        eventDate: value.eventDate,
        imageUrl: value.imageUrl ?? null,
        createdAt: String(value.createdAt ?? ''),
        score: computeDeityScore({
          ratingAverage,
          ratingCount,
          reactionCount,
          commentCount,
        }),
        ratingCount,
        ratingAverage,
        reactionCount,
        commentCount,
        emojiCounts,
        topEmojis: pickTopEmojis(emojiCounts),
        myEmojis: myEmojisByEntry.get(id) ?? [],
      }
    })
    items.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt))

    return json({
      ok: true,
      total: items.length,
      items,
      emojiOptions: [...EMOJI_OPTIONS],
      defaultEmojis: [...DEFAULT_EMOJIS],
      viewer: viewer
        ? { id: viewer.id, uid: `#${viewer.id}`, displayName: viewer.display_name }
        : null,
    })
  }

  return null
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const mediaResponse = await handleMediaApi(request, env, url)
  if (mediaResponse) return mediaResponse

  const authResponse = await handleAuth(request, env, url)
  if (authResponse) return authResponse

  const adminResponse = await handleAdmin(request, env, url)
  if (adminResponse) return adminResponse

  const contentResponse = await handleContentApi(request, env, url)
  if (contentResponse) return contentResponse

  const socialResponse = await handleSocialApi(request, env, url)
  if (socialResponse) return socialResponse

  const readResponse = await handleReadApi(request, env, url)
  if (readResponse) return readResponse

  return json({ ok: false, error: 'not_found' }, { status: 404 })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/api/v1/health') {
      let database = 'unavailable'
      try {
        const row = await env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>()
        database = row?.ok === 1 ? 'ok' : 'unavailable'
      } catch {
        database = 'unavailable'
      }

      return json({
        ok: database === 'ok',
        service: 'united-observation-log',
        version: APP_VERSION,
        runtime: 'cloudflare-workers',
        database,
      })
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url)
      } catch (error) {
        console.error('api request failed', error)
        return json({ ok: false, error: 'internal_error' }, { status: 500 })
      }
    }

    return new Response('Not Found', { status: 404 })
  },
}
