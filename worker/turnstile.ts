import type { Env } from './env'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const VERIFY_TIMEOUT_MS = 8000

const TEST_SECRETS = new Set([
  '1x0000000000000000000000000000000AA',
  '2x0000000000000000000000000000000AA',
  '3x0000000000000000000000000000000AA',
])

export type TurnstileFailureCode =
  | 'turnstile_required'
  | 'turnstile_failed'
  | 'turnstile_unavailable'

export type TurnstileResult = { ok: true } | { ok: false; code: TurnstileFailureCode }

interface SiteverifyResponse {
  success?: boolean
  action?: string
  hostname?: string
  'error-codes'?: string[]
}

/**
 * 校验 Cloudflare Turnstile token。
 * 校验失败时返回稳定的错误码，不把 Siteverify 的原始错误暴露给前端。
 */
export async function verifyTurnstile(
  request: Request,
  env: Env,
  token: unknown,
  expectedAction: 'login' | 'register',
): Promise<TurnstileResult> {
  const secret = env.TURNSTILE_SECRET_KEY
  if (!secret) {
    console.error('turnstile secret is not configured')
    return { ok: false, code: 'turnstile_unavailable' }
  }
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) {
    return { ok: false, code: 'turnstile_required' }
  }

  const form = new URLSearchParams({ secret, response: token.trim() })
  const remoteIp = request.headers.get('CF-Connecting-IP')
  if (remoteIp) form.set('remoteip', remoteIp)

  let response: Response
  try {
    response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    })
  } catch (error) {
    console.error('turnstile siteverify request failed', error)
    return { ok: false, code: 'turnstile_unavailable' }
  }
  if (!response.ok) {
    console.error('turnstile siteverify returned', response.status)
    return { ok: false, code: 'turnstile_unavailable' }
  }

  let payload: SiteverifyResponse
  try {
    payload = (await response.json()) as SiteverifyResponse
  } catch (error) {
    console.error('turnstile siteverify response was not json', error)
    return { ok: false, code: 'turnstile_unavailable' }
  }

  if (payload.success !== true) {
    console.warn('turnstile validation failed', { errorCodes: payload['error-codes'] ?? [] })
    return { ok: false, code: 'turnstile_failed' }
  }

  // 测试密钥的模拟响应不包含 action/hostname，本地开发只验证签名密钥本身。
  if (!TEST_SECRETS.has(secret)) {
    if (payload.action !== expectedAction) {
      console.warn('turnstile action mismatch', { action: payload.action, expectedAction })
      return { ok: false, code: 'turnstile_failed' }
    }
    const requestHost = new URL(request.url).hostname
    if (payload.hostname !== requestHost) {
      console.warn('turnstile hostname mismatch', { hostname: payload.hostname, requestHost })
      return { ok: false, code: 'turnstile_failed' }
    }
  }

  return { ok: true }
}
