import { useState } from 'react'
import { Icon } from './Icon'

const TIANDITU_KEY = '58dab168f1d872e7aa8af413a92b0e36'
const TIANDITU_SK = '47fbb0dd56d18ff31acd39c3b37d43dd'
const TIANDITU_BOUND = '73.66,3.83,135.08,53.56'

export const PLACE_SEARCH_HINT =
  '由于系统限制，部分具体场所可能无法搜索，建议获取周边地标性建筑（如地铁站、景点、机关单位等）的位置。'

export interface PlaceResult {
  name: string
  address: string
  lat: number
  lng: number
}

async function searchTianditu(keyword: string): Promise<PlaceResult[]> {
  const postStr = JSON.stringify({
    keyWord: keyword,
    level: 12,
    mapBound: TIANDITU_BOUND,
    queryType: 4,
    start: 0,
    count: 8,
  })
  const url =
    `https://api.tianditu.gov.cn/v2/search?postStr=${encodeURIComponent(postStr)}` +
    `&type=query&tk=${TIANDITU_KEY}&sk=${TIANDITU_SK}`
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('search_unavailable')
  const data = (await response.json()) as {
    suggests?: Array<{ name?: unknown; address?: unknown; lonlat?: unknown }>
  }
  return (data.suggests ?? [])
    .map((item) => {
      const name = typeof item.name === 'string' ? item.name : ''
      const address = typeof item.address === 'string' ? item.address : ''
      const lonlat = typeof item.lonlat === 'string' ? item.lonlat.split(',') : []
      const lng = Number(lonlat[0])
      const lat = Number(lonlat[1])
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
      return { name, address, lat, lng }
    })
    .filter((item): item is PlaceResult => item !== null)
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
      setResults(await searchTianditu(keyword))
      setSearched(true)
    } catch {
      setResults([])
      setError('地点搜索暂时不可用，请稍后再试。')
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
