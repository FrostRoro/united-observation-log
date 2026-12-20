import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import { useCollection } from '../lib/useCollection'
import type { EventItem } from '../types'

const TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'

const markerIcon = L.divIcon({
  className: 'obs-marker',
  html: '<span class="obs-marker-dot"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
  popupAnchor: [0, -12],
})

function hasCoordinates(event: EventItem): event is EventItem & { lat: number; lng: number } {
  return (
    typeof event.lat === 'number' &&
    typeof event.lng === 'number' &&
    Number.isFinite(event.lat) &&
    Number.isFinite(event.lng)
  )
}

function createPopup(event: EventItem): HTMLElement {
  const popup = document.createElement('div')
  popup.className = 'map-popup'

  const title = document.createElement('a')
  title.className = 'map-popup-title'
  title.href = `#event/${encodeURIComponent(event.id)}`
  title.textContent = event.title
  popup.appendChild(title)

  const meta = document.createElement('div')
  meta.className = 'map-popup-meta'
  meta.textContent = `${event.event_date}${event.city ? ` · ${event.city}` : ''}`
  popup.appendChild(meta)

  return popup
}

export function MapPage() {
  const { status, items } = useCollection<EventItem>('/api/v1/events')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersRef = useRef<L.LayerGroup | null>(null)
  const [tilesFailed, setTilesFailed] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = L.map(container, {
      center: [34, 108],
      zoom: 4,
      minZoom: 2,
      maxZoom: 12,
      worldCopyJump: true,
      attributionControl: true,
    })

    const tiles = L.tileLayer(TILE_URL, {
      minZoom: 3,
      maxZoom: 12,
      attribution: 'Tiles &copy; Esri — Source: Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    })
    tiles.on('tileerror', () => setTilesFailed(true))
    tiles.addTo(map)

    const markers = L.layerGroup().addTo(map)
    mapRef.current = map
    markersRef.current = markers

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
    const located = items.filter(hasCoordinates)

    for (const event of located) {
      L.marker([event.lat, event.lng], { icon: markerIcon })
        .bindPopup(createPopup(event), { closeButton: false, offset: [0, -6] })
        .addTo(layer)
    }

    if (located.length > 0) {
      const bounds = L.latLngBounds(located.map((event) => [event.lat, event.lng] as [number, number]))
      map.fitBounds(bounds, { padding: [56, 56], maxZoom: 6 })
    }
  }, [items])

  const locatedCount = items.filter(hasCoordinates).length

  return (
    <section className="page map-page" aria-label="观测地图">
      <div className="map-canvas map-canvas--live">
        <div ref={containerRef} className="map-leaflet" />
        <div className="map-overlay">
          {status === 'loading' && '地图加载中…'}
          {status === 'ready' && `${locatedCount} 个观测点`}
        </div>
        {status === 'error' && <div className="map-status">暂时无法读取活动</div>}
        {tilesFailed && <div className="map-status map-status--tiles">底图加载失败</div>}
      </div>
    </section>
  )
}
