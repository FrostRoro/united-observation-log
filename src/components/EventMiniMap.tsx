import { useEffect, useRef } from 'react'
import * as L from 'leaflet'
import { Icon } from './Icon'
import type { EventLocation, GeoPoint } from '../types'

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

function pointIcon(index: number, primary: boolean) {
  return L.divIcon({
    className: `mini-map-point${primary ? ' is-primary' : ''}`,
    html: `<span>${index}</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
}

function userIcon() {
  return L.divIcon({
    className: 'mini-map-user',
    html: '<span></span>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  })
}

export function EventMiniMap({
  orderedLocations,
  userLocation,
  navigationTarget,
  onNavigate,
  title,
}: {
  orderedLocations: EventLocation[]
  userLocation: GeoPoint | null
  navigationTarget: EventLocation | null
  onNavigate: () => void
  title: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || orderedLocations.length === 0) return

    const map = L.map(container, {
      center: [orderedLocations[0].lat, orderedLocations[0].lng],
      zoom: 14,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
    })

    const attribution = L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map)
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

    const routePoints: L.LatLngExpression[] = []
    if (userLocation) routePoints.push([userLocation.lat, userLocation.lng])
    for (const location of orderedLocations) {
      routePoints.push([location.lat, location.lng])
    }
    if (routePoints.length > 1) {
      L.polyline(routePoints, {
        color: '#2f9bd8',
        weight: 3,
        opacity: 0.9,
        dashArray: '5 7',
        className: 'mini-map-route',
      }).addTo(map)
    }

    const bounds = L.latLngBounds(routePoints)
    for (let index = 0; index < orderedLocations.length; index += 1) {
      const location = orderedLocations[index]
      L.marker([location.lat, location.lng], {
        icon: pointIcon(index + 1, location.isPrimary),
        keyboard: false,
      }).addTo(map)
    }
    if (userLocation) {
      L.marker([userLocation.lat, userLocation.lng], {
        icon: userIcon(),
        interactive: false,
        keyboard: false,
      }).addTo(map)
    }
    if (routePoints.length === 1) {
      map.setView(routePoints[0], 15)
    } else {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 })
    }

    return () => {
      map.remove()
    }
  }, [orderedLocations, userLocation])

  return (
    <div className="event-mini-map" role="region" aria-label={`${title}所在位置和打卡路线`}>
      <div className="event-mini-map-canvas" ref={containerRef} />
      {navigationTarget && (
        <button
          type="button"
          className="event-map-nav"
          onClick={onNavigate}
          aria-label={`导航到路线第 1 站 ${navigationTarget.name}`}
        >
          <Icon name="send" size={15} />
          导航到这里
        </button>
      )}
    </div>
  )
}
