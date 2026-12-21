import { useEffect, useRef } from 'react'
import * as L from 'leaflet'
import type { CheckinItem } from '../types'

const TIANDITU_KEY = '58dab168f1d872e7aa8af413a92b0e36'
const TIANDITU_SK = '47fbb0dd56d18ff31acd39c3b37d43dd'
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const TDT_ATTRIBUTION = '&copy; <a href="https://www.tianditu.gov.cn/">天地图</a>'
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors'

function tiandituUrl(layer: 'vec' | 'cva') {
  const sk = TIANDITU_SK ? `&sk=${encodeURIComponent(TIANDITU_SK)}` : ''
  return (
    `https://t{s}.tianditu.gov.cn/${layer}_w/wmts?SERVICE=WMTS&REQUEST=GetTile` +
    `&VERSION=1.0.0&LAYER=${layer}&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles` +
    `&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${encodeURIComponent(TIANDITU_KEY)}${sk}`
  )
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

function markerIcon(index: number) {
  return L.divIcon({
    className: 'profile-checkin-marker',
    html: `<span>${index}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

export function ProfileCheckinMap({ items }: { items: CheckinItem[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mappable = items.filter(
    (item) =>
      typeof item.lat === 'number' &&
      typeof item.lng === 'number' &&
      Number.isFinite(item.lat) &&
      Number.isFinite(item.lng),
  )
  const markerKey = mappable
    .map((item) => `${item.eventId}:${item.lat}:${item.lng}`)
    .join('|')

  useEffect(() => {
    const container = containerRef.current
    if (!container || mappable.length === 0) return

    const map = L.map(container, {
      center: [mappable[0].lat as number, mappable[0].lng as number],
      zoom: 12,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
    })

    const attribution = L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map)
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
      L.tileLayer(OSM_TILE_URL, {
        minZoom: 3,
        maxZoom: 18,
        detectRetina: true,
        className: 'osm-base',
      }).addTo(map)
      setAttribution(OSM_ATTRIBUTION)
    }

    let tileErrors = 0
    const handleTileError = () => {
      tileErrors += 1
      if (tileErrors >= 4) addOsmFallback()
    }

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

    const bounds: L.LatLngExpression[] = []
    mappable.forEach((item, index) => {
      const lat = item.lat as number
      const lng = item.lng as number
      bounds.push([lat, lng])
      const location = item.locationName ? ` · ${escapeHtml(item.locationName)}` : ''
      const popup = `
        <div class="profile-map-popup">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.eventDate)}${location}</span>
          <a href="#event/${encodeURIComponent(item.eventId)}">查看活动</a>
        </div>
      `
      L.marker([lat, lng], { icon: markerIcon(index + 1) })
        .bindPopup(popup, { closeButton: false, offset: [0, -8] })
        .addTo(map)
    })

    if (bounds.length === 1) {
      map.setView(bounds[0], 13)
    } else {
      map.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 13 })
    }

    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(container)
    const timer = window.setTimeout(() => map.invalidateSize(), 180)

    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
      map.remove()
    }
  }, [markerKey])

  return (
    <div className="profile-checkin-map" role="region" aria-label="我的活动打卡地图">
      <div className="profile-checkin-map-canvas" ref={containerRef} />
    </div>
  )
}
