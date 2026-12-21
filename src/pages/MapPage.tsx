import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import { useCollection } from '../lib/useCollection'
import type { EventItem } from '../types'

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TDT_ATTRIBUTION = '&copy; <a href="https://www.tianditu.gov.cn/">天地图</a>'
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors'

// Tianditu browser key. Tianditu may require the security key (sk) in addition
// to the API key (tk); when tiles fail the map falls back to OpenStreetMap.
const TIANDITU_KEY = '58dab168f1d872e7aa8af413a92b0e36'
const TIANDITU_SK = '47fbb0dd56d18ff31acd39c3b37d43dd'
const USE_TIANDITU = Boolean(TIANDITU_KEY)

function tiandituUrl(layer: 'vec' | 'cva') {
  const sk = TIANDITU_SK ? `&sk=${encodeURIComponent(TIANDITU_SK)}` : ''
  return (
    `https://t{s}.tianditu.gov.cn/${layer}_w/wmts?SERVICE=WMTS&REQUEST=GetTile` +
    `&VERSION=1.0.0&LAYER=${layer}&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles` +
    `&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${encodeURIComponent(TIANDITU_KEY)}${sk}`
  )
}

const markerIcon = L.divIcon({
  className: 'obs-marker',
  html: '<span class="obs-marker-dot"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  popupAnchor: [0, -10],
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
        subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
        className: 'tdt-base',
      })
      const labelLayer = L.tileLayer(tiandituUrl('cva'), {
        minZoom: 3,
        maxZoom: 18,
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
