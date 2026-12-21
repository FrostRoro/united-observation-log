import { useState } from 'react'
import { Icon } from './Icon'
import { ApiError, apiRequest } from '../lib/api'

export interface PlaceResult {
  name: string
  address: string
  lat: number
  lng: number
}

export function PlaceSearch({
  onSelect,
  placeholder = '搜索地点名称，例如：徐家汇书院',
}: {
  onSelect: (place: PlaceResult) => void
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[]>([])
  const [busy, setBusy] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')

  const search = async () => {
    const keyword = query.trim()
    if (keyword.length < 2) {
      setError('至少输入 2 个字符。')
      setResults([])
      setSearched(false)
      return
    }
    setBusy(true)
    setError('')
    setSearched(false)
    try {
      const payload = await apiRequest<{ ok: boolean; results: PlaceResult[] }>(
        `/api/v1/places/search?q=${encodeURIComponent(keyword)}`,
      )
      setResults(payload.results ?? [])
      setSearched(true)
    } catch (err) {
      setResults([])
      setError(
        err instanceof ApiError && err.status === 401
          ? '请先登录后再搜索地点。'
          : '地点搜索暂时不可用，请稍后再试。',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="place-search">
      <div className="place-search-row">
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void search()
            }
          }}
          placeholder={placeholder}
          aria-label="搜索地点"
          maxLength={80}
        />
        <button type="button" className="secondary-button place-search-button" onClick={() => void search()} disabled={busy}>
          <Icon name="pin" size={14} />
          {busy ? '搜索中…' : '搜索'}
        </button>
      </div>
      {error && (
        <p className="form-error place-search-error" role="alert">
          {error}
        </p>
      )}
      {searched && results.length === 0 && !error && (
        <p className="place-search-empty">没有找到地点，可以换个关键词试试。</p>
      )}
      {results.length > 0 && (
        <div className="place-results" role="listbox" aria-label="地点搜索结果">
          {results.map((place) => (
            <button
              type="button"
              className="place-result"
              key={`${place.name}-${place.lat}-${place.lng}`}
              onClick={() => {
                onSelect(place)
                setQuery(place.name)
                setResults([])
                setSearched(false)
                setError('')
              }}
            >
              <Icon name="pin" size={14} />
              <span>
                <strong>{place.name}</strong>
                {place.address && <small>{place.address}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
