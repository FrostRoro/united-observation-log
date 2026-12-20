import { useEffect, useState } from 'react'
import { getCollection } from './api'

export type LoadState<T> =
  | { status: 'loading'; items: T[] }
  | { status: 'ready'; items: T[] }
  | { status: 'error'; items: T[] }

interface CollectionState<T> {
  path: string
  status: 'loading' | 'ready' | 'error'
  items: T[]
}

export function useCollection<T>(path: string, reloadKey = 0): LoadState<T> {
  const [state, setState] = useState<CollectionState<T>>({
    path,
    status: 'loading',
    items: [],
  })

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false

    getCollection<T>(path, controller.signal)
      .then((items) => {
        if (!cancelled) setState({ path, status: 'ready', items })
      })
      .catch((error: unknown) => {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return
        setState({ path, status: 'error', items: [] })
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [path, reloadKey])

  if (state.path !== path) {
    return { status: 'loading', items: [] }
  }

  return { status: state.status, items: state.items }
}
