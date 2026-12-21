import type { EventLocation, GeoPoint } from '../types'

const PI = Math.PI
const A = 6378245.0
const EE = 0.006693421622965943

function outOfChina(lng: number, lat: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271
}

function transformLat(x: number, y: number): number {
  let result =
    -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  result += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0
  result += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0
  result += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0
  return result
}

function transformLng(x: number, y: number): number {
  let result = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  result += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0
  result += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0
  result += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0
  return result
}

/** WGS84 / CGCS2000（天地图）转 GCJ-02（高德、腾讯）。 */
export function wgs84ToGcj02(lng: number, lat: number): GeoPoint {
  if (outOfChina(lng, lat)) return { lat, lng }
  let dLat = transformLat(lng - 105.0, lat - 35.0)
  let dLng = transformLng(lng - 105.0, lat - 35.0)
  const radLat = (lat / 180.0) * PI
  let magic = Math.sin(radLat)
  magic = 1 - EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI)
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI)
  return { lat: lat + dLat, lng: lng + dLng }
}

/** GCJ-02 转 BD-09（百度）。 */
export function gcj02ToBd09(lng: number, lat: number): GeoPoint {
  const x = lng
  const y = lat
  const z = Math.sqrt(x * x + y * y) + 0.00002 * Math.sin((y * PI * 3000.0) / 180.0)
  const theta = Math.atan2(y, x) + 0.000003 * Math.cos((x * PI * 3000.0) / 180.0)
  return { lat: z * Math.sin(theta) + 0.006, lng: z * Math.cos(theta) + 0.0065 }
}

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const radius = 6371
  const dLat = ((b.lat - a.lat) * PI) / 180
  const dLng = ((b.lng - a.lng) * PI) / 180
  const lat1 = (a.lat * PI) / 180
  const lat2 = (b.lat * PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** 从起点出发，每次选择最近的未访问点，得到顺路顺序。 */
export function nearestNeighborRoute(
  start: GeoPoint | null,
  locations: EventLocation[],
): EventLocation[] {
  if (!start) return locations.slice()
  const remaining = locations.slice()
  const ordered: EventLocation[] = []
  let current = start
  while (remaining.length > 0) {
    let bestIndex = 0
    let bestDistance = Number.POSITIVE_INFINITY
    for (let index = 0; index < remaining.length; index += 1) {
      const distance = distanceKm(current, remaining[index])
      if (distance < bestDistance) {
        bestDistance = distance
        bestIndex = index
      }
    }
    const [next] = remaining.splice(bestIndex, 1)
    ordered.push(next)
    current = next
  }
  return ordered
}

export interface NavigationLink {
  id: string
  label: string
  href: string
}

export function buildNavigationLinks(location: {
  name: string
  lat: number
  lng: number
}): NavigationLink[] {
  const gcj = wgs84ToGcj02(location.lng, location.lat)
  const bd = gcj02ToBd09(gcj.lng, gcj.lat)
  const name = encodeURIComponent(location.name)
  const gcjPosition = `${gcj.lng.toFixed(6)},${gcj.lat.toFixed(6)}`

  return [
    {
      id: 'amap',
      label: '高德地图',
      href: `https://uri.amap.com/marker?position=${gcjPosition}&name=${name}&coordinate=gaode&callnative=1`,
    },
    {
      id: 'baidu',
      label: '百度地图',
      href: `https://api.map.baidu.com/marker?location=${bd.lat.toFixed(6)},${bd.lng.toFixed(6)}&title=${name}&content=${name}&output=html&coord_type=bd09&src=webapp.unitedobs`,
    },
    {
      id: 'tencent',
      label: '腾讯地图',
      href: `https://apis.map.qq.com/uri/v1/marker?marker=coord:${gcj.lat.toFixed(6)},${gcj.lng.toFixed(6)};title:${name};addr:${name}&referer=unitedobs`,
    },
    {
      id: 'apple',
      label: '苹果地图',
      href: `https://maps.apple.com/?ll=${location.lat.toFixed(6)},${location.lng.toFixed(6)}&q=${name}`,
    },
  ]
}
