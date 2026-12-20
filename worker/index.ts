const json = (body: unknown, init?: ResponseInit) =>
  Response.json(body, {
    headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) },
    ...init,
  });

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/v1/health') {
      return json({
        ok: true,
        service: 'united-observation-log',
        version: '0.1.0',
        runtime: 'cloudflare-workers',
      });
    }

    if (url.pathname.startsWith('/api/')) {
      return json({ ok: false, error: 'not_found' }, { status: 404 });
    }

    return new Response('Not Found', { status: 404 });
  },
};
