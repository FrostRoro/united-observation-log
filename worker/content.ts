import { getSessionUser, type UserRow } from './auth'
import { resolveCharacterTag } from './characters'
import type { Env } from './env'
import { json, readJson } from './http'

const unauthorized = () => json({ ok: false, error: 'unauthorized' }, { status: 401 })
const forbidden = () => json({ ok: false, error: 'forbidden' }, { status: 403 })
const invalidInput = () => json({ ok: false, error: 'invalid_input' }, { status: 400 })

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isValidTime(value: string): boolean {
  return value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function canManageContent(user: UserRow | null, authorId: string | null): boolean {
  if (!user) return false
  if (user.role === 'admin' || user.role === 'moderator') return true
  return Boolean(authorId && authorId === user.id)
}

async function authorizeContent(
  request: Request,
  env: Env,
  authorId: string | null,
): Promise<{ user: UserRow } | Response> {
  const user = await getSessionUser(request, env)
  if (!user) return unauthorized()
  if (!canManageContent(user, authorId)) return forbidden()
  return { user }
}

interface ProtagonistInput {
  userId: string | null
  name: string
}

async function resolveProtagonists(
  env: Env,
  value: unknown,
): Promise<ProtagonistInput[] | null> {
  if (!Array.isArray(value) || value.length > 10) return null
  const protagonists: ProtagonistInput[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') return null
    const record = item as { userId?: unknown; name?: unknown }
    if (typeof record.userId === 'string' && record.userId.trim()) {
      const targetId = record.userId.replace(/^#/, '').trim().toUpperCase()
      const target = await env.DB.prepare(
        "SELECT id, display_name FROM users WHERE id = ? AND status = 'active'",
      )
        .bind(targetId)
        .first<{ id: string; display_name: string }>()
      if (!target) return null
      if (!protagonists.some((entry) => entry.userId === target.id)) {
        protagonists.push({ userId: target.id, name: target.display_name })
      }
    } else {
      const name = typeof record.name === 'string' ? record.name.trim() : ''
      if (!name || name.length > 20) return null
      if (!protagonists.some((entry) => !entry.userId && entry.name === name)) {
        protagonists.push({ userId: null, name })
      }
    }
  }
  return protagonists
}

async function deleteEventContent(env: Env, eventId: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(
      'DELETE FROM comments WHERE entry_id IN (SELECT id FROM moment_entries WHERE event_id = ?)',
    ).bind(eventId),
    env.DB.prepare(
      'DELETE FROM ratings WHERE entry_id IN (SELECT id FROM moment_entries WHERE event_id = ?)',
    ).bind(eventId),
    env.DB.prepare(
      'DELETE FROM emoji_reactions WHERE entry_id IN (SELECT id FROM moment_entries WHERE event_id = ?)',
    ).bind(eventId),
    env.DB.prepare(
      'DELETE FROM moment_protagonists WHERE entry_id IN (SELECT id FROM moment_entries WHERE event_id = ?)',
    ).bind(eventId),
    env.DB.prepare('DELETE FROM moment_entries WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM event_locations WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM event_checkins WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM event_comments WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM event_ratings WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM event_emoji_reactions WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM moment_submissions WHERE event_id = ?').bind(eventId),
    env.DB.prepare('DELETE FROM events WHERE id = ?').bind(eventId),
  ])
}

async function deleteMomentContent(env: Env, entryId: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM comments WHERE entry_id = ?').bind(entryId),
    env.DB.prepare('DELETE FROM ratings WHERE entry_id = ?').bind(entryId),
    env.DB.prepare('DELETE FROM emoji_reactions WHERE entry_id = ?').bind(entryId),
    env.DB.prepare('DELETE FROM moment_protagonists WHERE entry_id = ?').bind(entryId),
    env.DB.prepare('DELETE FROM moment_entries WHERE id = ?').bind(entryId),
  ])
}

export async function handleContentApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response | null> {
  const path = url.pathname
  const isWrite = request.method === 'PATCH' || request.method === 'DELETE'
  if (!isWrite) return null

  const eventMatch = path.match(/^\/api\/v1\/events\/([^/]+)$/)
  if (eventMatch) {
    const eventId = decodeURIComponent(eventMatch[1])
    const event = await env.DB.prepare('SELECT * FROM events WHERE id = ? AND published = 1')
      .bind(eventId)
      .first<Record<string, unknown>>()
    if (!event) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const authorId = typeof event.author_id === 'string' && event.author_id ? event.author_id : null
    const guard = await authorizeContent(request, env, authorId)
    if (guard instanceof Response) return guard

    if (request.method === 'DELETE') {
      await deleteEventContent(env, eventId)
      return json({ ok: true })
    }

    const body = await readJson<Record<string, unknown>>(request)
    if (!body) return invalidInput()
    const title = body.title !== undefined ? cleanText(body.title, 120) : String(event.title ?? '')
    const category =
      body.category !== undefined
        ? body.category === 'fan' || body.category === 'official'
          ? body.category
          : null
        : String(event.category ?? '')
    const mode =
      body.mode !== undefined
        ? body.mode === 'online' || body.mode === 'offline'
          ? body.mode
          : null
        : String(event.mode ?? '')
    const eventDate =
      body.eventDate !== undefined ? cleanText(body.eventDate, 10) : String(event.event_date ?? '')
    const startTime =
      body.startTime !== undefined ? cleanText(body.startTime, 5) : String(event.start_time ?? '')
    const endTime =
      body.endTime !== undefined ? cleanText(body.endTime, 5) : String(event.end_time ?? '')
    const characterTag =
      body.characters !== undefined
        ? resolveCharacterTag(body.characters)
        : typeof event.character_tag === 'string' && event.character_tag
          ? event.character_tag
          : '综合'
    if (
      !title ||
      !category ||
      !mode ||
      !isIsoDate(eventDate) ||
      !isValidTime(startTime) ||
      !isValidTime(endTime) ||
      !characterTag
    ) {
      return invalidInput()
    }
    let lat = typeof event.lat === 'number' && Number.isFinite(event.lat) ? event.lat : null
    let lng = typeof event.lng === 'number' && Number.isFinite(event.lng) ? event.lng : null
    if (body.lat !== undefined || body.lng !== undefined) {
      if (
        typeof body.lat !== 'number' ||
        typeof body.lng !== 'number' ||
        !Number.isFinite(body.lat) ||
        !Number.isFinite(body.lng)
      ) {
        return invalidInput()
      }
      lat = body.lat
      lng = body.lng
    }
    const now = new Date().toISOString()
    await env.DB.prepare(
      `UPDATE events
          SET title = ?, description = ?, category = ?, mode = ?, city = ?, venue = ?,
              lat = ?, lng = ?, event_date = ?, start_time = ?, end_time = ?, host = ?,
              character_tag = ?, updated_at = ?
        WHERE id = ?`,
    )
      .bind(
        title,
        body.description !== undefined
          ? cleanText(body.description, 5000)
          : String(event.description ?? ''),
        category,
        mode,
        body.city !== undefined ? cleanText(body.city, 60) || null : event.city ?? null,
        body.venue !== undefined ? cleanText(body.venue, 120) || null : event.venue ?? null,
        lat,
        lng,
        eventDate,
        startTime,
        endTime,
        body.host !== undefined ? cleanText(body.host, 120) : String(event.host ?? ''),
        characterTag,
        now,
        eventId,
      )
      .run()
    if (lat !== null && lng !== null) {
      const primary = await env.DB.prepare(
        'SELECT id FROM event_locations WHERE event_id = ? AND is_primary = 1 ORDER BY sort_order ASC LIMIT 1',
      )
        .bind(eventId)
        .first<{ id: string }>()
      if (primary) {
        await env.DB.prepare(
          'UPDATE event_locations SET name = ?, lat = ?, lng = ? WHERE id = ?',
        )
          .bind(
            body.venue !== undefined ? cleanText(body.venue, 120) || '活动地点' : String(event.venue ?? '活动地点'),
            lat,
            lng,
            primary.id,
          )
          .run()
      } else {
        await env.DB.prepare(
          `INSERT INTO event_locations
             (id, event_id, name, lat, lng, sort_order, is_primary, created_at)
           VALUES (?, ?, ?, ?, ?, 0, 1, ?)`,
        )
          .bind(
            `loc-${eventId}`,
            eventId,
            body.venue !== undefined ? cleanText(body.venue, 120) || '活动地点' : String(event.venue ?? '活动地点'),
            lat,
            lng,
            now,
          )
          .run()
      }
    }
    const item = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(eventId).first()
    return json({ ok: true, item })
  }

  const newsMatch = path.match(/^\/api\/v1\/news\/([^/]+)$/)
  if (newsMatch) {
    const newsId = decodeURIComponent(newsMatch[1])
    const news = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ?')
      .bind(newsId)
      .first<Record<string, unknown>>()
    if (!news) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const authorId = typeof news.author_id === 'string' && news.author_id ? news.author_id : null
    const guard = await authorizeContent(request, env, authorId)
    if (guard instanceof Response) return guard

    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM news_posts WHERE id = ?').bind(newsId).run()
      return json({ ok: true })
    }

    const body = await readJson<Record<string, unknown>>(request)
    if (!body) return invalidInput()
    const title = body.title !== undefined ? cleanText(body.title, 160) : String(news.title ?? '')
    const section =
      body.section !== undefined
        ? body.section === 'activity' || body.section === 'community'
          ? body.section
          : null
        : String(news.section ?? '')
    const characterTag =
      body.characters !== undefined
        ? resolveCharacterTag(body.characters)
        : typeof news.character_tag === 'string' && news.character_tag
          ? news.character_tag
          : '综合'
    if (!title || !section || !characterTag) return invalidInput()
    await env.DB.prepare(
      `UPDATE news_posts
          SET section = ?, category = ?, title = ?, excerpt = ?, body = ?, source = ?,
              character_tag = ?, updated_at = ?
        WHERE id = ?`,
    )
      .bind(
        section,
        body.category !== undefined
          ? cleanText(body.category, 40) || '资讯'
          : String(news.category ?? '资讯'),
        title,
        body.excerpt !== undefined
          ? cleanText(body.excerpt, 300)
          : String(news.excerpt ?? ''),
        body.body !== undefined ? cleanText(body.body, 20000) : String(news.body ?? ''),
        body.source !== undefined
          ? cleanText(body.source, 120) || '联合观测站'
          : String(news.source ?? '联合观测站'),
        characterTag,
        new Date().toISOString(),
        newsId,
      )
      .run()
    const item = await env.DB.prepare('SELECT * FROM news_posts WHERE id = ?').bind(newsId).first()
    return json({ ok: true, item })
  }

  const momentMatch = path.match(/^\/api\/v1\/hall\/([^/]+)$/)
  if (momentMatch) {
    const entryId = decodeURIComponent(momentMatch[1])
    const moment = await env.DB.prepare(
      'SELECT id, author_id, title, detail, tag, protagonist, protagonist_user_id FROM moment_entries WHERE id = ? AND status = ?',
    )
      .bind(entryId, 'published')
      .first<{
        id: string
        author_id: string | null
        title: string
        detail: string
        tag: string
        protagonist: string
        protagonist_user_id: string | null
      }>()
    if (!moment) return json({ ok: false, error: 'not_found' }, { status: 404 })
    const guard = await authorizeContent(request, env, moment.author_id)
    if (guard instanceof Response) return guard

    if (request.method === 'DELETE') {
      await deleteMomentContent(env, entryId)
      return json({ ok: true })
    }

    const body = await readJson<Record<string, unknown>>(request)
    if (!body) return invalidInput()
    const title = body.title !== undefined ? cleanText(body.title, 160) : moment.title
    const detail = body.detail !== undefined ? cleanText(body.detail, 10000) : moment.detail
    const tag =
      body.tag !== undefined
        ? body.tag === '难绷' || body.tag === '感动'
          ? body.tag
          : null
        : moment.tag
    if (!title || !tag) return invalidInput()

    let protagonists: ProtagonistInput[] | null = null
    if (body.protagonists !== undefined) {
      protagonists = await resolveProtagonists(env, body.protagonists)
      if (!protagonists) return invalidInput()
    }

    const now = new Date().toISOString()
    const firstProtagonist = protagonists?.[0]
    const statements = [
      env.DB.prepare(
        `UPDATE moment_entries
            SET title = ?, detail = ?, tag = ?, protagonist = ?, protagonist_user_id = ?, updated_at = ?
          WHERE id = ?`,
      ).bind(
        title,
        detail,
        tag,
        protagonists ? (firstProtagonist?.name ?? '') : moment.protagonist,
        protagonists ? (firstProtagonist?.userId ?? null) : moment.protagonist_user_id,
        now,
        entryId,
      ),
    ]
    if (protagonists) {
      statements.push(
        env.DB.prepare('DELETE FROM moment_protagonists WHERE entry_id = ?').bind(entryId),
        ...protagonists.map((protagonist) =>
          env.DB.prepare(
            'INSERT INTO moment_protagonists (entry_id, user_id, name, created_at) VALUES (?, ?, ?, ?)',
          ).bind(entryId, protagonist.userId, protagonist.name, now),
        ),
      )
    }
    await env.DB.batch(statements)

    const item = await env.DB.prepare(
      'SELECT id, title, detail, tag, event_id, author_id, updated_at FROM moment_entries WHERE id = ?',
    )
      .bind(entryId)
      .first()
    return json({ ok: true, item })
  }

  return null
}
