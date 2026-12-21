import { useEffect, useRef } from 'react'
import * as L from 'leaflet'

const TIANDITU_KEY = '58dab168f1d872e7aa8af413a92b0e36'
const TIANDITU_SK = '47fbb0dd56d18ff31acd39c3b37d43dd'

function tiandituUrl(layer: 'vec' | 'cva') {
  const sk = TIANDITU_SK ? `&sk=${encodeURIComponent(TIANDITU_SK)}` : ''
  return (
    `https://t{s}.tianditu.gov.cn/${layer}_w/wmts?SERVICE=WMTS&REQUEST=GetTile` +
    `&VERSION=1.0.0&LAYER=${layer}&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles` +
    `&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${encodeURIComponent(TIANDITU_KEY)}${sk}`
  )
}

function markerIcon() {
  return L.divIcon({
    className: 'mini-map-marker',
    html: '<span class="mini-map-marker-dot"></span>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

export function EventMiniMap({ lat, lng, title }: { lat: number; lng: number; title: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = L.map(container, {
      center: [lat, lng],
      zoom: 15,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
    })

    const attribution = L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map)
    attribution.addAttribution('&copy; <a href="https://www.tianditu.gov.cn/">天地图</a>')

    L.tileLayer(tiandituUrl('vec'), {
      minZoom: 3,
      maxZoom: 18,
      detectRetina: true,
      subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
      className: 'tdt-base',
    }).addTo(map)
    L.tileLayer(tiandituUrl('cva'), {
      minZoom: 3,
      maxZoom: 18,
      detectRetina: true,
      subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
      zIndex: 410,
      className: 'tdt-label',
    }).addTo(map)
    L.marker([lat, lng], { icon: markerIcon(), keyboard: false }).addTo(map)

    return () => {
      map.remove()
    }
  }, [lat, lng])

  return (
    <div
      ref={containerRef}
      className="event-mini-map"
      role="img"
      aria-label={`${title}所在位置`}
    />
  )
}
