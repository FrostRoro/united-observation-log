interface CollectionResponse<T> {
  ok: boolean
  total: number
  items: T[]
}

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers,
  })

  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const errorCode =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error?: unknown }).error ?? 'request_failed')
        : 'request_failed'
    throw new ApiError(response.status, errorCode)
  }

  return payload as T
}

export async function apiUploadImage(
  file: File,
): Promise<{ ok: boolean; id: string; url: string; contentType: string; size: number }> {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/api/v1/media/upload', {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
    headers: { Accept: 'application/json' },
  })
  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  if (!response.ok) {
    const errorCode =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error?: unknown }).error ?? 'request_failed')
        : 'request_failed'
    throw new ApiError(response.status, errorCode)
  }
  return payload as { ok: boolean; id: string; url: string; contentType: string; size: number }
}

export async function getCollection<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const payload = await apiRequest<Partial<CollectionResponse<T>>>(path, { signal })
  if (!Array.isArray(payload.items)) {
    throw new Error('Unexpected response shape')
  }
  return payload.items
}

export const errorCode = (error: unknown): string =>
  error instanceof ApiError ? error.code : 'network_error'
