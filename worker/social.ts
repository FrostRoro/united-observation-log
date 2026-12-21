import { getSessionUser } from './auth'
import type { Env } from './env'
import { json, readJson } from './http'

const methodNotAllowed = () => json({ ok: false, error: 'method_not_allowed' }, { status: 405 })
const unauthorized = () => json({ ok: false, error: 'unauthorized' }, { status: 401 })
const invalidInput = () => json({ ok: false, error: 'invalid_input' }, { status: 400 })

const ALLOWED_TAGS = ['名场面', '笑死', '离谱', '温柔', '感动']
const ALLOWED_REACTIONS = ['laugh', 'iconic', 'moved']
const ALLOWED_NEWS_CATEGORIES = ['同人', '返图', '指南', '闲谈']

function clean(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

async function publishedEntry(env: Env, id: string): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT id FROM moment_entries WHERE id = ? AND status = 'published'",
  )
    .bind(id)
    .first<{ id: string }>()
  return Boolean(row)
}

async function reactionSummary(env: Env, entryId: string, userId: string) {
  const countsResult = await env.DB.prepare(
    'SELECT kind, COUNT(*) AS count FROM reactions WHERE entry_id = ? GROUP BY kind',
  )
    .bind(entryId)
    .all<{ kind: string; count: number }>()
  const myResult = await env.DB.prepare(
    'SELECT kind FROM reactions WHERE entry_id = ? AND user_id = ?',
  )
    .bind(entryId, userId)
    .all<{ kind: string }>()

  const reactionCounts = { laugh: 0, iconic: 0, moved: 0 }
  for (const row of countsResult.results ?? []) {
    if (row.kind === 'laugh' || row.kind === 'iconic' || row.kind === 'moved') {
      reactionCounts[row.kind] = row.count
    }
  }
  return {
    reactionCounts,
    myReactions: (myResult.results ?? []).map((row) => row.kind),
  }
}

export async function handleSocialApi(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response | null> {
  const path = url.pathname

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
      kind?: unknown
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
      const aggregate = await env.DB.prepare(
        'SELECT COUNT(*) AS count, AVG(stars) AS average FROM ratings WHERE entry_id = ?',
      )
        .bind(entryId)
        .first<{ count: number; average: number | null }>()
      return json({
        ok: true,
        myRating: stars,
        ratingCount: aggregate?.count ?? 0,
        ratingAverage: aggregate?.average ?? null,
      })
    }

    if (action === 'reactions') {
      const kind = payload?.kind
      if (typeof kind !== 'string' || !ALLOWED_REACTIONS.includes(kind)) return invalidInput()
      const existing = await env.DB.prepare(
        'SELECT 1 AS present FROM reactions WHERE user_id = ? AND entry_id = ? AND kind = ?',
      )
        .bind(user.id, entryId, kind)
        .first<{ present: number }>()
      if (existing) {
        await env.DB.prepare(
          'DELETE FROM reactions WHERE user_id = ? AND entry_id = ? AND kind = ?',
        )
          .bind(user.id, entryId, kind)
          .run()
      } else {
        await env.DB.prepare(
          'INSERT INTO reactions (user_id, entry_id, kind, created_at) VALUES (?, ?, ?, ?)',
        )
          .bind(user.id, entryId, kind, new Date().toISOString())
          .run()
      }
      const summary = await reactionSummary(env, entryId, user.id)
      return json({ ok: true, ...summary })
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
      },
      { status: 201 },
    )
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
    }>(request)
    const eventId = clean(payload?.eventId, 80)
    const title = clean(payload?.title, 120)
    const body = clean(payload?.body, 1000)
    const tag = clean(payload?.tag, 20) || '名场面'
    if (title.length < 4 || !ALLOWED_TAGS.includes(tag)) return invalidInput()
    if (!eventId) return invalidInput()

    const event = await env.DB.prepare('SELECT id FROM events WHERE id = ? AND published = 1')
      .bind(eventId)
      .first<{ id: string }>()
    if (!event) return json({ ok: false, error: 'event_not_found' }, { status: 404 })

    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO moment_submissions
         (id, user_id, event_id, title, body, tag, anonymous, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    )
      .bind(id, user.id, eventId, title, body, tag, payload?.anonymous === true ? 1 : 0, new Date().toISOString())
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
    }>(request)
    const title = clean(payload?.title, 80)
    const body = clean(payload?.body, 2000)
    const category = clean(payload?.category, 20) || '同人'
    if (title.length < 4 || body.length < 4 || !ALLOWED_NEWS_CATEGORIES.includes(category)) {
      return invalidInput()
    }

    const id = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO news_submissions (id, user_id, category, title, body, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    )
      .bind(id, user.id, category, title, body, new Date().toISOString())
      .run()
    return json({ ok: true, id, status: 'pending' }, { status: 201 })
  }

  if (path === '/api/v1/me/submissions') {
    if (request.method !== 'GET') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const [momentResult, newsResult] = await Promise.all([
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
    ])
    return json({
      ok: true,
      moment: momentResult.results ?? [],
      news: newsResult.results ?? [],
    })
  }

  if (path === '/api/v1/me/stats') {
    if (request.method !== 'GET') return methodNotAllowed()
    const user = await getSessionUser(request, env)
    if (!user) return unauthorized()
    const [ratings, comments, moments, news] = await Promise.all([
      env.DB.prepare('SELECT COUNT(*) AS count FROM ratings WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
      env.DB.prepare("SELECT COUNT(*) AS count FROM comments WHERE user_id = ? AND status = 'published'").bind(user.id).first<{ count: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM moment_submissions WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM news_submissions WHERE user_id = ?').bind(user.id).first<{ count: number }>(),
    ])
    return json({
      ok: true,
      stats: {
        ratings: ratings?.count ?? 0,
        comments: comments?.count ?? 0,
        moments: moments?.count ?? 0,
        news: news?.count ?? 0,
      },
    })
  }

  return null
}
