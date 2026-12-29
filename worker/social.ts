import { getSessionUser } from './auth'
import {
  EVENT_EMOJIS,
  isAllowedEmoji,
  isAllowedEventEmoji,
  pickTopEmojis,
} from './emojis'
import type { Env } from './env'
import { json, readJson } from './http'
import { cleanMediaUrl, cleanMediaUrls } from './media'
import { computeDeityScore } from './score'
import { resolveCharacterTag } from './characters'
import { shanghaiDate, visitorHash } from './traffic'

const methodNotAllowed = () => json({ ok: false, error: 'method_not_allowed' }, { status: 405 })
const unauthorized = () => json({ ok: false, error: 'unauthorized' }, { status: 401 })
const invalidInput = () => json({ ok: false, error: 'invalid_input' }, { status: 400 })

const ALLOWED_NEWS_CATEGORIES = ['同人', '返图', '指南', '闲谈']

const canPublishWithoutReview = (user: { role: string }): boolean =>
  user.role === 'admin' || user.role === 'moderator'

interface EntryStats {
  ratingCount: number
  ratingAverage: number | null
  reactionCount: number
  commentCount: number
  score: number
}

function clean(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isValidTime(value: string): boolean {
  return value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function isValidGroupLink(value: string): boolean {
  return (
    value.length <= 500 &&
    (value.startsWith('https://') || value.startsWith('http://') || value.startsWith('mqqapi://'))
  )
}

async function publishedEntry(env: Env, id: string): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT id FROM moment_entries WHERE id = ? AND status = 'published'",
  )
    .bind(id)
    .first<{ id: string }>()
  return Boolean(row)
}

async function entryStats(env: Env, entryId: string): Promise<EntryStats> {
  const row = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM ratings WHERE entry_id = ?) AS ratingCount,
       (SELECT AVG(stars) FROM ratings WHERE entry_id = ?) AS ratingAverage,
       (SELECT COUNT(*) FROM emoji_reactions WHERE entry_id = ?) AS reactionCount,
       (SELECT COUNT(*) FROM comments WHERE entry_id = ? AND status = 'published') AS commentCount`,
  )
    .bind(entryId, entryId, entryId, entryId)
    .first<{
      ratingCount: number
      ratingAverage: number | null
      reactionCount: number
      commentCount: number
    }>()

  const stats = {
    ratingCount: row?.ratingCount ?? 0,
    ratingAverage: row?.ratingAverage ?? null,
    reactionCount: row?.reactionCount ?? 0,
    commentCount: row?.commentCount ?? 0,
  }
  return {
    ...stats,
    score: computeDeityScore({
      ratingAverage: stats.ratingAverage,
      ratingCount: stats.ratingCount,
      reactionCount: stats.reactionCount,
      commentCount: stats.commentCount,
    }),
  }
}

async function emojiSummary(env: Env, entryId: string, userId: string) {
  const [countsResult, myResult] = await Promise.all([
    env.DB.prepare(
      'SELECT emoji, COUNT(*) AS count FROM emoji_reactions WHERE entry_id = ? GROUP BY emoji',
    )
      .bind(entryId)
      .all<{ emoji: string; count: number }>(),
    env.DB.prepare('SELECT emoji FROM emoji_reactions WHERE entry_id = ? AND user_id = ?')
      .bind(entryId, userId)
      .all<{ emoji: string }>(),
  ])

  const emojiCounts: Record<string, number> = {}
  for (const row of countsResult.results ?? []) {
    emojiCounts[row.emoji] = row.count
  }
  return {
    emojiCounts,
    topEmojis: pickTopEmojis(emojiCounts),
    myEmojis: (myResult.results ?? []).map((row) => row.emoji),
  }
}

async function eventInteractions(env: Env, eventId: string, userId: string | null) {
  const [commentsResult, ratingAggregate, emojiResult, myEmojiResult, myRating] = await Promise.all([
    env.DB.prepare(
      `SELECT c.id, c.body, c.created_at AS createdAt,
              COALESCE(u.display_name, '观测者') AS userName,
              COALESCE(u.id, c.user_id) AS userUid
         FROM event_comments c
         LEFT JOIN users u ON u.id = c.user_id
        WHERE c.event_id = ? AND c.status = 'published'
        ORDER BY c.created_at DESC, c.id DESC`,
    )
      .bind(eventId)
      .all(),
    env.DB.prepare(
      'SELECT COUNT(*) AS count, AVG(stars) AS average FROM event_ratings WHERE event_id = ?',
    )
      .bind(eventId)
      .first<{ count: number; average: number | null }>(),
    env.DB.prepare(
      'SELECT emoji, COUNT(*) AS count FROM event_emoji_reactions WHERE event_id = ? GROUP BY emoji',
    )
      .bind(eventId)
      .all<{ emoji: string; count: number }>(),
    userId
      ? env.DB.prepare(
          'SELECT emoji FROM event_emoji_reactions WHERE event_id = ? AND user_id = ?',
        )
          .bind(eventId, userId)
          .all<{ emoji: string }>()
      : Promise.resolve({ results: [] as Array<{ emoji: string }> }),
    userId
      ? env.DB.prepare('SELECT stars FROM event_ratings WHERE event_id = ? AND user_id = ?')
          .bind(eventId, userId)
          .first<{ stars: number }>()
      : Promise.resolve(null),
  ])
  const emojiCounts: Record<string, number> = {}
  for (const row of emojiResult.results ?? []) {
    emojiCounts[row.emoji] = row.count
  }
  return {
    comments: commentsResult.results ?? [],
    ratingCount: ratingAggregate?.count ?? 0,
    ratingAverage: ratingAggregate?.average ?? null,
    myRating: myRating?.stars ?? null,
    emojiCounts,
    myEmojis: (myEmojiResult.results ?? []).map((row) => row.emoji),
    emojiOptions: [...EVENT_EMOJIS],
    reactionCount: Object.values(emojiCounts).reduce((sum, count) => sum + count, 0),
  }
}

export async function handleSocialApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response | null> {
  const path = url.pathname

  if (path === '/api/v1/traffic/visit') {
    if (request.method !== 'POST') return methodNotAllowed()
    const payload = await readJson<{ path?: unknown }>(request)
    const rawPath = typeof payload?.path === 'string' ? payload.path.trim().slice(0, 120) : '#map'
    const visitPath = rawPath.startsWith('#') || rawPath.startsWith('/') ? rawPath : `#${rawPath}`
    const now = new Date()
    const day = shanghaiDate(now)
    const visitor = await visitorHash(request, day, env)
    await env.DB.prepare(
      `INSERT INTO site_traffic (day, visitor_hash, path, views, first_seen, last_seen)
       VALUES (?, ?, ?, 1, ?, ?)
       ON CONFLICT(day, visitor_hash, path)
       DO UPDATE SET views = views + 1, last_seen = excluded.last_seen`,
    )
      .bind(day, visitor, visitPath, now.toISOString(), now.toISOString())
      .run()
    return json({ ok: true }, { status: 201 })
  }

  const hallActionMatch = path.match(/^\/api\/v1\/hall\/([^/]+)\/(rating|reactions|comments)$/)
  if (hallActionMatch) {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const entryId = decodeURIComponent(hallActionMatch[1])
    if (!(await publishedEntry(env, entryId))) {
      return json({ ok: false, error: 'not_found' }, { status: 404 })
    }
    const action = hallActionMatch[2]
    const payload = await readJson<{
      stars?: unknown
      emoji?: unknown
      body?: unknown
    }>(request)

    if (action === 'rating') {
      const stars = payload?.stars
      if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) {
        return invalidInput()
      }
      const now = new Date().toISOString()
      await env.DB.prepare(
        `INSERT INTO ratings (user_id, entry_id, stars, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, entry_id) DO UPDATE SET stars = excluded.stars, updated_at = excluded.updated_at`,
      )
        .bind(user.id, entryId, stars, now, now)
        .run()
      return json({ ok: true, myRating: stars, ...(await entryStats(env, entryId)) })
    }

    if (action === 'reactions') {
      const emoji = payload?.emoji
      if (!isAllowedEmoji(emoji)) return invalidInput()
      const existing = await env.DB.prepare(
        'SELECT 1 AS present FROM emoji_reactions WHERE user_id = ? AND entry_id = ? AND emoji = ?',
      )
        .bind(user.id, entryId, emoji)
        .first<{ present: number }>()
      if (existing) {
        await env.DB.prepare(
          'DELETE FROM emoji_reactions WHERE user_id = ? AND entry_id = ? AND emoji = ?',
        )
          .bind(user.id, entryId, emoji)
          .run()
      } else {
        await env.DB.prepare(
          'INSERT INTO emoji_reactions (user_id, entry_id, emoji, created_at) VALUES (?, ?, ?, ?)',
        )
          .bind(user.id, entryId, emoji, new Date().toISOString())
          .run()
      }
      return json({
        ok: true,
        emoji,
        ...(await emojiSummary(env, entryId, user.id)),
        ...(await entryStats(env, entryId)),
      })
    }

    const body = clean(payload?.body, 500)
    if (body.length < 1) return invalidInput()
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO comments (id, entry_id, user_id, body, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'published', ?, ?)`,
    )
      .bind(id, entryId, user.id, body, now, now)
      .run()
    return json(
      {
        ok: true,
        comment: {
          id,
          body,
          createdAt: now,
          userName: user.display_name,
          userUid: user.id,
        },
        ...(await entryStats(env, entryId)),
      },
      { status: 201 },
    )
  }

  const protagonistClaimMatch = path.match(/^\/api\/v1\/hall\/([^/]+)\/protagonists\/claim$/)
  if (protagonistClaimMatch) {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const entryId = decodeURIComponent(protagonistClaimMatch[1])
    const entry = await env.DB.prepare(
      "SELECT id FROM moment_entries WHERE id = ? AND status = 'published'",
    )
      .bind(entryId)
      .first<{ id: string }>()
    if (!entry) return json({ ok: false, error: 'not_found' }, { status: 404 })
    await env.DB.prepare(
      `INSERT OR IGNORE INTO moment_protagonists (entry_id, user_id, name, created_at)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(entryId, user.id, user.display_name, new Date().toISOString())
      .run()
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
    return json({
      ok: true,
      protagonists: (result.results ?? []).map((row) => ({
        userId: row.userId,
        uid: row.userId ? `#${row.userId}` : null,
        displayName: row.displayName || row.name || '观测者',
        name: row.name || row.displayName || '观测者',
      })),
    })
  }

  const eventInteractionMatch = path.match(
    /^\/api\/v1\/events\/([^/]+)\/(interactions|rating|reactions|comments)$/,
  )
  if (eventInteractionMatch) {
    const eventId = decodeURIComponent(eventInteractionMatch[1])
    const action = eventInteractionMatch[2]
    const event = await env.DB.prepare('SELECT id FROM events WHERE id = ? AND published = 1')
      .bind(eventId)
      .first<{ id: string }>()
    if (!event) return json({ ok: false, error: 'not_found' }, { status: 404 })

    if (action === 'interactions') {
      if (request.method !== 'GET') return methodNotAllowed()
      const viewer = await getSessionUser(request, env)
      return json({
        ok: true,
        ...(await eventInteractions(env, eventId, viewer?.id ?? null)),
        viewer: viewer
          ? { id: viewer.id, uid: `#${viewer.id}`, displayName: viewer.display_name }
          : null,
      })
    }

    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const payload = await readJson<{
      stars?: unknown
      emoji?: unknown
      body?: unknown
    }>(request)

    if (action === 'rating') {
      const stars = payload?.stars
      if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) {
        return invalidInput()
      }
      const now = new Date().toISOString()
      await env.DB.prepare(
        `INSERT INTO event_ratings (event_id, user_id, stars, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(event_id, user_id) DO UPDATE SET stars = excluded.stars, updated_at = excluded.updated_at`,
      )
        .bind(eventId, user.id, stars, now, now)
        .run()
      return json({ ok: true, ...(await eventInteractions(env, eventId, user.id)) })
    }

    if (action === 'reactions') {
      const emoji = payload?.emoji
      if (!isAllowedEventEmoji(emoji)) return invalidInput()
      const existing = await env.DB.prepare(
        'SELECT 1 AS present FROM event_emoji_reactions WHERE event_id = ? AND user_id = ? AND emoji = ?',
      )
        .bind(eventId, user.id, emoji)
        .first<{ present: number }>()
      if (existing) {
        await env.DB.prepare(
          'DELETE FROM event_emoji_reactions WHERE event_id = ? AND user_id = ? AND emoji = ?',
        )
          .bind(eventId, user.id, emoji)
          .run()
      } else {
        await env.DB.prepare(
          `INSERT INTO event_emoji_reactions (event_id, user_id, emoji, created_at)
           VALUES (?, ?, ?, ?)`,
        )
          .bind(eventId, user.id, emoji, new Date().toISOString())
          .run()
      }
      return json({ ok: true, ...(await eventInteractions(env, eventId, user.id)) })
    }

    const body = clean(payload?.body, 500)
    if (body.length < 1) return invalidInput()
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO event_comments (id, event_id, user_id, body, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'published', ?, ?)`,
    )
      .bind(id, eventId, user.id, body, now, now)
      .run()
    return json(
      {
        ok: true,
        comment: {
          id,
          body,
          createdAt: now,
          userName: user.display_name,
          userUid: `#${user.id}`,
        },
        ...(await eventInteractions(env, eventId, user.id)),
      },
      { status: 201 },
    )
  }

  const checkinMatch = path.match(/^\/api\/v1\/events\/([^/]+)\/checkin$/)
  if (checkinMatch) {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const eventId = decodeURIComponent(checkinMatch[1])
    const event = await env.DB.prepare('SELECT id FROM events WHERE id = ? AND published = 1')
      .bind(eventId)
      .first<{ id: string }>()
    if (!event) return json({ ok: false, error: 'not_found' }, { status: 404 })
    await env.DB.prepare(
      `INSERT OR IGNORE INTO event_checkins (event_id, user_id, created_at)
       VALUES (?, ?, ?)`,
    )
      .bind(eventId, user.id, new Date().toISOString())
      .run()
    return json({ ok: true, checkedIn: true })
  }

  if (path === '/api/v1/submissions/moment') {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const payload = await readJson<{
      eventId?: unknown
      title?: unknown
      body?: unknown
      tag?: unknown
      anonymous?: unknown
      protagonistUserId?: unknown
      protagonistName?: unknown
      protagonists?: unknown
      imageUrl?: unknown
    }>(request)
    const eventId = clean(payload?.eventId, 80)
    const title = clean(payload?.title, 120)
    const body = clean(payload?.body, 1000)
    const imageUrl = cleanMediaUrl(payload?.imageUrl, env)
    if (imageUrl === null) return invalidInput()
    const rawTag = typeof payload?.tag === 'string' ? payload.tag.trim() : ''
    const tag = rawTag || '难绷'
    const tagLength = Array.from(tag).length
    if (
      title.length < 4 ||
      tag === '名场面' ||
      /\s/.test(tag) ||
      tagLength < 2 ||
      tagLength > 4
    ) {
      return invalidInput()
    }
    if (!eventId) return invalidInput()

    const protagonists: Array<{ userId: string | null; name: string }> = []
    const addUserProtagonist = async (rawId: unknown) => {
      if (typeof rawId !== 'string') return false
      const targetId = rawId.replace(/^#/, '').trim().toUpperCase()
      const target = await env.DB.prepare(
        "SELECT id, display_name FROM users WHERE id = ? AND status = 'active'",
      )
        .bind(targetId)
        .first<{ id: string; display_name: string }>()
      if (!target) return false
      if (!protagonists.some((item) => item.userId === target.id)) {
        protagonists.push({ userId: target.id, name: target.display_name })
      }
      return true
    }
    const addNameProtagonist = (rawName: unknown) => {
      if (typeof rawName !== 'string') return false
      const name = rawName.trim()
      if (name.length === 0) return true
      if (name.length > 20) return false
      if (!protagonists.some((item) => !item.userId && item.name === name)) {
        protagonists.push({ userId: null, name })
      }
      return true
    }

    if (Array.isArray(payload?.protagonists)) {
      if (payload.protagonists.length > 10) return invalidInput()
      for (const item of payload.protagonists) {
        if (!item || typeof item !== 'object') return invalidInput()
        const record = item as { userId?: unknown; name?: unknown }
        if (record.userId !== undefined && record.userId !== null && record.userId !== '') {
          if (!(await addUserProtagonist(record.userId))) return invalidInput()
        } else if (!addNameProtagonist(record.name)) {
          return invalidInput()
        }
      }
    } else if (payload?.protagonists !== undefined && payload?.protagonists !== null) {
      return invalidInput()
    } else {
      if (
        payload?.protagonistUserId !== undefined &&
        payload?.protagonistUserId !== null &&
        payload?.protagonistUserId !== ''
      ) {
        if (!(await addUserProtagonist(payload.protagonistUserId))) return invalidInput()
      } else if (typeof payload?.protagonistName === 'string') {
        if (!addNameProtagonist(payload.protagonistName)) return invalidInput()
      }
    }

    const firstProtagonist = protagonists[0]
    const event = await env.DB.prepare('SELECT id FROM events WHERE id = ? AND published = 1')
      .bind(eventId)
      .first<{ id: string }>()
    if (!event) return json({ ok: false, error: 'event_not_found' }, { status: 404 })

    const id = crypto.randomUUID()
    if (canPublishWithoutReview(user)) {
      const now = new Date().toISOString()
      await env.DB.prepare(
        `INSERT INTO moment_entries
           (id, event_id, author_id, title, detail, protagonist, protagonist_note,
            protagonist_user_id, tag, score, status, created_at, updated_at, image_url)
         VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 0, 'published', ?, ?, ?)`,
      )
        .bind(
          id,
          eventId,
          payload?.anonymous === true ? null : user.id,
          title,
          body || title,
          firstProtagonist?.name ?? '',
          firstProtagonist?.userId ?? null,
          tag,
          now,
          now,
          imageUrl || null,
        )
        .run()
      for (const protagonist of protagonists) {
        let name = protagonist.name
        if (!name && protagonist.userId) {
          const target = await env.DB.prepare(
            'SELECT display_name FROM users WHERE id = ?',
          )
            .bind(protagonist.userId)
            .first<{ display_name: string }>()
          name = target?.display_name ?? ''
        }
        await env.DB.prepare(
          `INSERT OR IGNORE INTO moment_protagonists (entry_id, user_id, name, created_at)
           VALUES (?, ?, ?, ?)`,
        )
          .bind(id, protagonist.userId, name, now)
          .run()
      }
      return json({ ok: true, id, status: 'published' }, { status: 201 })
    }
    await env.DB.prepare(
      `INSERT INTO moment_submissions
         (id, user_id, event_id, title, body, tag, anonymous,
          protagonist_user_id, protagonist_name, protagonists, status, created_at, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    )
      .bind(
        id,
        user.id,
        eventId,
        title,
        body,
        tag,
        payload?.anonymous === true ? 1 : 0,
        firstProtagonist?.userId ?? null,
        firstProtagonist?.name ?? '',
        JSON.stringify(protagonists),
        new Date().toISOString(),
        imageUrl || null,
      )
      .run()
    return json({ ok: true, id, status: 'pending' }, { status: 201 })
  }

  if (path === '/api/v1/submissions/event') {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const payload = await readJson<{
      title?: unknown
      description?: unknown
      category?: unknown
      mode?: unknown
      city?: unknown
      venue?: unknown
      lat?: unknown
      lng?: unknown
      eventDate?: unknown
      startTime?: unknown
      endTime?: unknown
      host?: unknown
      groupName?: unknown
      groupNumber?: unknown
      groupLink?: unknown
      characters?: unknown
      coverUrl?: unknown
    }>(request)
    const title = clean(payload?.title, 120)
    const description = clean(payload?.description, 2000)
    const category = payload?.category === 'fan' ? 'fan' : payload?.category === 'official' ? 'official' : null
    const mode = payload?.mode === 'online' ? 'online' : payload?.mode === 'offline' ? 'offline' : null
    const eventDate = clean(payload?.eventDate, 10)
    const startTime = clean(payload?.startTime, 5)
    const endTime = clean(payload?.endTime, 5)
    const city = clean(payload?.city, 60) || null
    const venue = clean(payload?.venue, 120) || null
    const host = clean(payload?.host, 120)
    const groupName = clean(payload?.groupName, 40)
    const groupNumber = clean(payload?.groupNumber, 12)
    const groupLink = clean(payload?.groupLink, 500)
    const hasLat = typeof payload?.lat === 'number' && Number.isFinite(payload.lat)
    const hasLng = typeof payload?.lng === 'number' && Number.isFinite(payload.lng)
    const characterTag = resolveCharacterTag(payload?.characters)
    const coverUrl = cleanMediaUrl(payload?.coverUrl, env)
    if (coverUrl === null) return invalidInput()
    if (
      title.length < 4 ||
      description.length < 4 ||
      !category ||
      !mode ||
      !characterTag ||
      !isIsoDate(eventDate) ||
      !isValidTime(startTime) ||
      !isValidTime(endTime) ||
      (hasLat && (payload.lat as number) < -90) ||
      (hasLat && (payload.lat as number) > 90) ||
      (hasLng && (payload.lng as number) < -180) ||
      (hasLng && (payload.lng as number) > 180) ||
      hasLat !== hasLng
    ) {
      return invalidInput()
    }
    if (category !== 'fan' && (groupName || groupNumber || groupLink)) {
      return invalidInput()
    }
    if (groupName || groupNumber || groupLink) {
      if (!groupName || !/^\d{5,12}$/.test(groupNumber)) return invalidInput()
      if (groupLink && !isValidGroupLink(groupLink)) return invalidInput()
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    if (canPublishWithoutReview(user)) {
      await env.DB.prepare(
        `INSERT INTO events
           (id, title, description, category, mode, city, venue, lat, lng, event_date,
            start_time, end_time, timezone, host, attendees, published, created_at, updated_at,
            group_name, group_number, group_link, character_tag, author_id, cover_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CST', ?, 0, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          title,
          description,
          category,
          mode,
          city,
          venue,
          hasLat ? payload?.lat : null,
          hasLng ? payload?.lng : null,
          eventDate,
          startTime,
          endTime,
          host,
          now,
          now,
          groupName || null,
          groupNumber || null,
          groupLink || null,
          characterTag,
          user.id,
          coverUrl || null,
        )
        .run()
      if (hasLat && hasLng) {
        await env.DB.prepare(
          `INSERT INTO event_locations
             (id, event_id, name, lat, lng, sort_order, is_primary, created_at)
           VALUES (?, ?, ?, ?, ?, 0, 1, ?)`,
        )
          .bind(
            `loc-${id}`,
            id,
            venue || city || '活动地点',
            payload?.lat,
            payload?.lng,
            now,
          )
          .run()
      }
      return json({ ok: true, id, status: 'published' }, { status: 201 })
    }

    await env.DB.prepare(
      `INSERT INTO event_submissions
         (id, user_id, title, description, category, mode, city, venue, lat, lng,
          event_date, start_time, end_time, host, group_name, group_number, group_link,
          character_tag, status, created_at, cover_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    )
      .bind(
        id,
        user.id,
        title,
        description,
        category,
        mode,
        city,
        venue,
        hasLat ? payload?.lat : null,
        hasLng ? payload?.lng : null,
        eventDate,
        startTime,
        endTime,
        host,
        groupName || null,
        groupNumber || null,
        groupLink || null,
        characterTag,
        new Date().toISOString(),
        coverUrl || null,
      )
      .run()
    return json({ ok: true, id, status: 'pending' }, { status: 201 })
  }

  if (path === '/api/v1/submissions/news') {
    if (request.method !== 'POST') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const payload = await readJson<{
      title?: unknown
      body?: unknown
      category?: unknown
      characters?: unknown
      images?: unknown
    }>(request)
    const title = clean(payload?.title, 80)
    const body = clean(payload?.body, 2000)
    const category = clean(payload?.category, 20) || '同人'
    const characterTag = resolveCharacterTag(payload?.characters)
    const images = cleanMediaUrls(payload?.images, env, 9)
    if (images === null) return invalidInput()
    if (
      title.length < 4 ||
      body.length < 4 ||
      !ALLOWED_NEWS_CATEGORIES.includes(category) ||
      !characterTag
    ) {
      return invalidInput()
    }

    const id = crypto.randomUUID()
    if (canPublishWithoutReview(user)) {
      const now = new Date().toISOString()
      await env.DB.prepare(
        `INSERT INTO news_posts
           (id, section, category, title, excerpt, body, source, official, pinned, status,
            published_at, created_at, updated_at, character_tag, author_id, cover_url, images)
         VALUES (?, 'community', ?, ?, ?, ?, '社区投稿', 0, 0, 'published', ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          category,
          title,
          body.slice(0, 120),
          body,
          now,
          now,
          now,
          characterTag,
          user.id,
          images[0] ?? null,
          JSON.stringify(images),
        )
        .run()
      return json({ ok: true, id, status: 'published' }, { status: 201 })
    }
    await env.DB.prepare(
      `INSERT INTO news_submissions
         (id, user_id, category, title, body, character_tag, status, created_at, images, cover_url)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    )
      .bind(
        id,
        user.id,
        category,
        title,
        body,
        characterTag,
        new Date().toISOString(),
        JSON.stringify(images),
        images[0] ?? null,
      )
      .run()
    return json({ ok: true, id, status: 'pending' }, { status: 201 })
  }

  if (path === '/api/v1/me/submissions') {
    if (request.method !== 'GET') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const [momentResult, newsResult, eventResult] = await Promise.all([
      env.DB.prepare(
        `SELECT ms.id, ms.event_id AS eventId, ms.title, ms.body, ms.tag, ms.anonymous,
                ms.status, ms.review_note AS reviewNote, ms.created_at AS createdAt,
                e.title AS eventTitle
           FROM moment_submissions ms
           LEFT JOIN events e ON e.id = ms.event_id
          WHERE ms.user_id = ?
          ORDER BY ms.created_at DESC`,
      )
        .bind(user.id)
        .all(),
      env.DB.prepare(
        `SELECT id, category, title, body, status, review_note AS reviewNote, created_at AS createdAt
           FROM news_submissions
          WHERE user_id = ?
          ORDER BY created_at DESC`,
      )
        .bind(user.id)
        .all(),
      env.DB.prepare(
        `SELECT id, category, mode, title, event_date AS eventDate, city, venue,
                status, review_note AS reviewNote, created_at AS createdAt
           FROM event_submissions
          WHERE user_id = ?
          ORDER BY created_at DESC`,
      )
        .bind(user.id)
        .all(),
    ])
    return json({
      ok: true,
      moment: momentResult.results ?? [],
      news: newsResult.results ?? [],
      event: eventResult.results ?? [],
    })
  }

  if (path === '/api/v1/me/checkins') {
    if (request.method !== 'GET') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const result = await env.DB.prepare(
      `SELECT c.event_id AS eventId, c.created_at AS checkedAt, e.title,
              e.event_date AS eventDate, e.mode, e.city, e.venue,
              COALESCE(
                (SELECT l.name FROM event_locations l
                  WHERE l.event_id = e.id AND l.is_primary = 1 LIMIT 1),
                e.venue, e.city
              ) AS locationName,
              COALESCE(
                (SELECT l.lat FROM event_locations l
                  WHERE l.event_id = e.id AND l.is_primary = 1 LIMIT 1),
                e.lat
              ) AS lat,
              COALESCE(
                (SELECT l.lng FROM event_locations l
                  WHERE l.event_id = e.id AND l.is_primary = 1 LIMIT 1),
                e.lng
              ) AS lng
         FROM event_checkins c
         JOIN events e ON e.id = c.event_id
        WHERE c.user_id = ? AND e.published = 1
        ORDER BY c.created_at DESC`,
    )
      .bind(user.id)
      .all()
    return json({ ok: true, items: result.results ?? [] })
  }

  if (path === '/api/v1/me/stats') {
    if (request.method !== 'GET') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const [ratings, comments, moments, news, events, checkins] = await Promise.all([
      env.DB.prepare(
        `SELECT
           (SELECT COUNT(*) FROM ratings WHERE user_id = ?) +
           (SELECT COUNT(*) FROM event_ratings WHERE user_id = ?) AS count`,
      )
        .bind(user.id, user.id)
        .first<{ count: number }>(),
      env.DB.prepare(
        `SELECT
           (SELECT COUNT(*) FROM comments WHERE user_id = ? AND status = 'published') +
           (SELECT COUNT(*) FROM event_comments WHERE user_id = ? AND status = 'published') AS count`,
      )
        .bind(user.id, user.id)
        .first<{ count: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM moment_submissions WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM news_submissions WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM event_submissions WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM event_checkins WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
    ])
    return json({
      ok: true,
      stats: {
        ratings: ratings?.count ?? 0,
        comments: comments?.count ?? 0,
        moments: moments?.count ?? 0,
        news: news?.count ?? 0,
        events: events?.count ?? 0,
        checkins: checkins?.count ?? 0,
      },
    })
  }

  return null
}
