interface CollectionResponse<T> {
  ok: boolean
  total: number
  items: T[]
}

export async function getCollection<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const response = await fetch(path, {
    signal,
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  const payload = (await response.json()) as Partial<CollectionResponse<T>>
  if (!Array.isArray(payload.items)) {
    throw new Error('Unexpected response shape')
  }

  return payload.items
}
