import type { Env } from './env'

const SHANGHAI = 'Asia/Shanghai'
const DAY_MS = 24 * 60 * 60 * 1000

function dateParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SHANGHAI,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values: Record<string, string> = {}
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value
  }
  return values
}

export function shanghaiDate(date = new Date()): string {
  const parts = dateParts(date)
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function recentShanghaiDates(days: number): string[] {
  const today = shanghaiDate()
  const start = new Date(`${today}T00:00:00+08:00`).getTime()
  return Array.from({ length: days }, (_, index) =>
    shanghaiDate(new Date(start - (days - 1 - index) * DAY_MS)),
  )
}

export async function visitorHash(request: Request, day: string, env: Env): Promise<string> {
  const ip =
    request.headers.get('CF-Connecting-IP') ??
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
    'unknown'
  const userAgent = request.headers.get('User-Agent') ?? ''
  const salt = env.APP_ORIGIN ?? 'united-observation-log'
  const bytes = new TextEncoder().encode(`${day}|${ip}|${userAgent}|${salt}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32)
}
