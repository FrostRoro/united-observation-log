export interface Env {
  DB: D1Database
}

const json = (body: unknown, init?: ResponseInit) =>
  Response.json(body, {
    headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) },
    ...init,
  })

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
        version: '0.1.0',
        runtime: 'cloudflare-workers',
        database,
      })
    }

    if (request.method !== 'GET') {
      return json({ ok: false, error: 'method_not_allowed' }, { status: 405 })
    }

    try {
      if (url.pathname === '/api/v1/events') {
        const result = await env.DB.prepare(
          `SELECT id, title, category, mode, city, venue, event_date, start_time, end_time,
                  timezone, host, attendees
             FROM events
            WHERE published = 1
            ORDER BY event_date ASC, start_time ASC`,
        ).all()
        const items = result.results ?? []
        return json({ ok: true, total: items.length, items })
      }

      if (url.pathname === '/api/v1/news') {
        const section = url.searchParams.get('section') === 'community' ? 'community' : 'activity'
        const result = await env.DB.prepare(
          `SELECT id, section, category, title, excerpt, source, official, pinned, published_at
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

      if (url.pathname === '/api/v1/hall') {
        const result = await env.DB.prepare(
          `SELECT m.id, m.event_id AS eventId, m.title, m.tag, m.score,
                  m.protagonist, m.protagonist_note AS protagonistNote,
                  e.title AS eventTitle, e.event_date AS eventDate
             FROM moment_entries m
             JOIN events e ON e.id = m.event_id
            WHERE m.status = 'published'
            ORDER BY m.score DESC, m.created_at DESC
            LIMIT 100`,
        ).all()
        const items = result.results ?? []
        return json({ ok: true, total: items.length, items })
      }
    } catch (error) {
      console.error('api query failed', error)
      return json({ ok: false, error: 'database_unavailable' }, { status: 500 })
    }

    if (url.pathname.startsWith('/api/')) {
      return json({ ok: false, error: 'not_found' }, { status: 404 })
    }

    return new Response('Not Found', { status: 404 })
  },
}
