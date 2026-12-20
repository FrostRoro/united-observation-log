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

    // The community main site will live on the apex/www hostnames later.
    // Until then, send visitors to the logging app on log.unitedobs.com.
    if (url.hostname === 'unitedobs.com' || url.hostname === 'www.unitedobs.com') {
      return Response.redirect(`https://log.unitedobs.com${url.pathname}${url.search}`, 301)
    }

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

    if (url.pathname.startsWith('/api/')) {
      return json({ ok: false, error: 'not_found' }, { status: 404 })
    }

    return new Response('Not Found', { status: 404 })
  },
}
