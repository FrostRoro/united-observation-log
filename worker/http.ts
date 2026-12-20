export const json = (body: unknown, init?: ResponseInit) =>
  Response.json(body, {
    headers: { 'Cache-Control': 'no-store', ...(init?.headers ?? {}) },
    ...init,
  })

export async function readJson<T>(request: Request): Promise<T | null> {
  try {
    const body: unknown = await request.json()
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as T
    return null
  } catch {
    return null
  }
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie')
  if (!header) return null

  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    const key = part.slice(0, separator).trim()
    if (key !== name) continue
    const value = part.slice(separator + 1).trim()
    if (!value) return null
    try {
      return decodeURIComponent(value)
    } catch {
      return value
    }
  }
  return null
}
