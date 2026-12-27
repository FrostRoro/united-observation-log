import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import { Icon } from '../components/Icon'
import { useCollection } from '../lib/useCollection'
import type { Theme } from '../lib/useTheme'
import type { EventItem } from '../types'

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TDT_ATTRIBUTION = '&copy; <a href="https://www.tianditu.gov.cn/">天地图</a>'
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors'

// Tianditu browser key. Tianditu may require the security key (sk) in addition
// to the API key (tk); when tiles fail the map falls back to OpenStreetMap.
const TIANDITU_KEY = '58dab168f1d872e7aa8af413a92b0e36'
const TIANDITU_SK = '47fbb0dd56d18ff31acd39c3b37d43dd'
const USE_TIANDITU = Boolean(TIANDITU_KEY)

type MapFilter = 'all' | 'official' | 'fan'

const mapFilters: Array<{ key: MapFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'official', label: '官方' },
  { key: 'fan', label: '同人' },
]

const pad2 = (value: number) => String(value).padStart(2, '0')
const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function weekdayShort(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return weekdayNames[new Date(year, month - 1, day).getDay()]
}

function dateLabel(date: string): string {
  return `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日 · ${weekdayShort(date)}`
}

function tiandituUrl(layer: 'vec' | 'cva') {
  const sk = TIANDITU_SK ? `&sk=${encodeURIComponent(TIANDITU_SK)}` : ''
  return (
    `https://t{s}.tianditu.gov.cn/${layer}_w/wmts?SERVICE=WMTS&REQUEST=GetTile` +
    `&VERSION=1.0.0&LAYER=${layer}&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles` +
    `&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${encodeURIComponent(TIANDITU_KEY)}${sk}`
  )
}

function eventMarkerIcon(selected: boolean) {
  return L.divIcon({
    className: `obs-marker${selected ? ' is-selected' : ''}`,
    html: '<span class="obs-marker-dot"></span>',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
}

function hasCoordinates(event: EventItem): event is EventItem & { lat: number; lng: number } {
  return (
    typeof event.lat === 'number' &&
    typeof event.lng === 'number' &&
    Number.isFinite(event.lat) &&
    Number.isFinite(event.lng)
  )
}

function matchesFilter(event: EventItem, filter: MapFilter): boolean {
  return filter === 'all' || event.category === filter
}

function sortByDateAsc(a: EventItem, b: EventItem): number {
  return (
    a.event_date.localeCompare(b.event_date) ||
    (a.start_time || '').localeCompare(b.start_time || '')
  )
}

function pickDefaultEvent(events: EventItem[], today: string): EventItem | null {
  if (events.length === 0) return null
  const upcoming = events.filter((event) => event.event_date >= today).sort(sortByDateAsc)
  if (upcoming.length > 0) return upcoming[0]
  return events.slice().sort((a, b) => b.event_date.localeCompare(a.event_date))[0]
}

function eventTime(event: EventItem): string {
  if (!event.start_time && !event.end_time) return ''
  return `${event.start_time || '—'}${event.end_time ? `–${event.end_time}` : ''}`
}

function eventVenue(event: EventItem): string {
  if (event.mode === 'online') return '线上'
  return [event.city, event.venue].filter(Boolean).join(' · ') || '线下'
}

export function MapPage({ theme }: { theme: Theme }) {
  const { status, items } = useCollection<EventItem>('/api/v1/events')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersRef = useRef<L.LayerGroup | null>(null)
  const [tilesFailed, setTilesFailed] = useState(false)
  const [mapFilter, setMapFilter] = useState<MapFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [todayDate] = useState(() => new Date())
  const today = `${todayDate.getFullYear()}-${pad2(todayDate.getMonth() + 1)}-${pad2(todayDate.getDate())}`

  const locatedEvents = items.filter(hasCoordinates)
  const visibleEvents = locatedEvents
    .filter((event) => matchesFilter(event, mapFilter))
    .sort(sortByDateAsc)
  const selectedEvent = dismissed
    ? null
    : visibleEvents.find((event) => event.id === selectedId) ?? pickDefaultEvent(visibleEvents, today)
  const selectedEventId = selectedEvent?.id ?? null

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = L.map(container, {
      center: [34, 108],
      zoom: 4,
      minZoom: 2,
      maxZoom: 12,
      worldCopyJump: true,
      zoomControl: false,
      attributionControl: false,
    })

    // Leaflet's default prefix puts "Leaflet" before the map provider. The
    // custom control keeps the provider attribution as the only credit.
    const attribution = L.control
      .attribution({ position: 'bottomright', prefix: false })
      .addTo(map)
    let currentAttribution = ''
    const setAttribution = (text: string) => {
      if (currentAttribution) attribution.removeAttribution(currentAttribution)
      attribution.addAttribution(text)
      currentAttribution = text
    }

    let fallbackAdded = false
    const tdtLayers: L.TileLayer[] = []

    const addOsmFallback = () => {
      if (fallbackAdded) return
      fallbackAdded = true
      for (const layer of tdtLayers) map.removeLayer(layer)
      let osmErrors = 0
      L.tileLayer(OSM_TILE_URL, {
        minZoom: 3,
        maxZoom: 18,
        detectRetina: true,
        className: 'osm-base',
      })
        .on('tileerror', () => {
          osmErrors += 1
          if (osmErrors >= 4) setTilesFailed(true)
        })
        .addTo(map)
      setAttribution(OSM_ATTRIBUTION)
    }

    let tileErrors = 0
    const handleTileError = () => {
      tileErrors += 1
      if (tileErrors >= 4) addOsmFallback()
    }

    if (USE_TIANDITU) {
      const baseLayer = L.tileLayer(tiandituUrl('vec'), {
        minZoom: 3,
        maxZoom: 18,
        detectRetina: true,
        subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
        className: 'tdt-base',
      })
      const labelLayer = L.tileLayer(tiandituUrl('cva'), {
        minZoom: 3,
        maxZoom: 18,
        detectRetina: true,
        subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
        zIndex: 410,
        className: 'tdt-label',
      })
      tdtLayers.push(baseLayer, labelLayer)
      baseLayer.on('tileerror', handleTileError).addTo(map)
      labelLayer.on('tileerror', handleTileError).addTo(map)
      setAttribution(TDT_ATTRIBUTION)
    } else {
      addOsmFallback()
    }

    const markers = L.layerGroup().addTo(map)
    mapRef.current = map
    markersRef.current = markers

    // Tapping empty map dismisses the event card; markers stop propagation.
    map.on('click', () => {
      setSelectedId(null)
      setDismissed(true)
    })

    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(container)
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 200)

    return () => {
      window.clearTimeout(resizeTimer)
      observer.disconnect()
      map.remove()
      mapRef.current = null
      markersRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = markersRef.current
    if (!map || !layer) return

    layer.clearLayers()
    const events = items
      .filter(hasCoordinates)
      .filter((event) => matchesFilter(event, mapFilter))
      .sort(sortByDateAsc)

    for (const event of events) {
      const isSelected = event.id === selectedEventId
      L.marker([event.lat, event.lng], {
        icon: eventMarkerIcon(isSelected),
        zIndexOffset: isSelected ? 1000 : 0,
        bubblingMouseEvents: false,
      })
        .on('click', () => {
          setDismissed(false)
          setSelectedId(event.id)
        })
        .addTo(layer)
    }
  }, [items, mapFilter, selectedEventId])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const events = items
      .filter(hasCoordinates)
      .filter((event) => matchesFilter(event, mapFilter))
    if (events.length === 0) return
    const bounds = L.latLngBounds(events.map((event) => [event.lat, event.lng] as [number, number]))
    map.fitBounds(bounds, {
      paddingTopLeft: [48, 96],
      paddingBottomRight: [48, 220],
      maxZoom: 6,
    })
  }, [items, mapFilter])

  const chooseFilter = (next: MapFilter) => {
    setMapFilter(next)
    setSelectedId(null)
    setDismissed(false)
  }

  return (
    <section
      className={`page map-page map-page--immersive map-page--${theme}`}
      aria-label="观测地图"
    >
      <div className="map-canvas map-canvas--live">
        <div ref={containerRef} className="map-leaflet" />

        <div className="map-toolbar" role="tablist" aria-label="地图筛选">
          {mapFilters.map((filter) => {
            const count = locatedEvents.filter((event) => matchesFilter(event, filter.key)).length
            return (
              <button
                key={filter.key}
                type="button"
                role="tab"
                aria-selected={mapFilter === filter.key}
                className={`filter-chip${mapFilter === filter.key ? ' is-active' : ''}`}
                onClick={() => chooseFilter(filter.key)}
              >
                <span className={`filter-dot filter-dot--${filter.key}`} />
                {filter.label}
                <span className="filter-count">{count}</span>
              </button>
            )
          })}
        </div>

        <a className="map-calendar-link" href="#activities">
          <Icon name="calendar" size={14} />
          按日期查看活动
        </a>

        <a className="map-online-link" href="#online">
          <Icon name="signal" size={14} />
          线上观测
        </a>

        <div className="map-zoom" role="group" aria-label="地图缩放">
          <button
            type="button"
            className="map-zoom-button"
            aria-label="放大地图"
            onClick={() => mapRef.current?.zoomIn()}
          >
            <Icon name="plus" size={17} />
          </button>
          <button
            type="button"
            className="map-zoom-button"
            aria-label="缩小地图"
            onClick={() => mapRef.current?.zoomOut()}
          >
            <Icon name="minus" size={17} />
          </button>
        </div>

        {status === 'error' && <div className="map-status">暂时无法读取活动</div>}
        {tilesFailed && <div className="map-status map-status--tiles">底图加载失败</div>}

        {selectedEvent && (
          <a className="map-event-card" href={`#event/${encodeURIComponent(selectedEvent.id)}`}>
            <span className="event-tags">
              <span className={`tag tag--${selectedEvent.category}`}>
                {selectedEvent.category === 'official' ? '官方' : '同人'}
              </span>
              <span className={`tag tag--${selectedEvent.mode}`}>
                {selectedEvent.mode === 'online' ? '线上' : '线下'}
              </span>
              {selectedEvent.event_date === today && <span className="tag tag--today">今天</span>}
            </span>
            <strong className="map-event-title">{selectedEvent.title}</strong>
            <span className="map-event-meta">
              <span>
                <Icon name="calendar" size={13} />
                {dateLabel(selectedEvent.event_date)}
              </span>
              {eventTime(selectedEvent) && (
                <span>
                  <Icon name="clock" size={13} />
                  {eventTime(selectedEvent)}
                </span>
              )}
              <span>
                <Icon name="pin" size={13} />
                {eventVenue(selectedEvent)}
              </span>
            </span>
            <span className="map-event-footer">
              <span>{visibleEvents.length} 个观测点</span>
              <span className="map-event-link">
                查看详情
                <Icon name="chevron" size={14} />
              </span>
            </span>
          </a>
        )}
      </div>
    </section>
  )
}
