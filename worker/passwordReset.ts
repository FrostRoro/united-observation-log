import { Resend } from 'resend'
import {
  hashPassword,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
} from './auth'
import type { Env } from './env'

export const PASSWORD_RESET_TTL_MINUTES = 10
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000
const PASSWORD_RESET_HOURLY_LIMIT = 5
const PASSWORD_RESET_MAX_ATTEMPTS = 5
const PASSWORD_RESET_FROM = '联合观测日志 <noreply@mail.unitedobs.com>'

interface ResetUser {
  id: string
  email: string | null
  display_name: string
}

async function hashCode(userId: string, code: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${userId}:${code}`),
  )
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function createCode(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
}

async function sendCodeEmail(
  env: Env,
  user: ResetUser,
  code: string,
  id: string,
): Promise<boolean> {
  if (!env.RESEND_API_KEY || !user.email) return false
  const resend = new Resend(env.RESEND_API_KEY)
  const safeName = user.display_name.replace(/[<>&]/g, '')
  try {
    const { data, error } = await resend.emails.send(
      {
        from: PASSWORD_RESET_FROM,
        to: [user.email],
        subject: '联合观测日志密码重置验证码',
        text: `${safeName}，你的密码重置验证码是 ${code}，${PASSWORD_RESET_TTL_MINUTES} 分钟内有效。如果不是你本人操作，请忽略这封邮件。`,
        html: `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#102033"><p>${safeName}，你好：</p><p>你的密码重置验证码是：</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#087ea4">${code}</p><p>验证码 ${PASSWORD_RESET_TTL_MINUTES} 分钟内有效。验证邮箱后即可设置新密码。</p><p>如果不是你本人操作，请忽略这封邮件。</p><p>联合观测日志</p></div>`,
      },
      { idempotencyKey: `password-reset/${id}` },
    )
    if (error) {
      console.error('password reset email failed', {
        userId: user.id,
        name: error.name,
        message: error.message,
      })
      return false
    }
    console.log('password reset email sent', { userId: user.id, emailId: data?.id })
    return true
  } catch (error) {
    console.error('password reset email request failed', {
      userId: user.id,
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

export async function requestPasswordReset(
  env: Env,
  rawEmail: unknown,
): Promise<{ ok: boolean; error?: string; retryAfterSeconds?: number }> {
  const email = normalizeEmail(rawEmail)
  if (!isValidEmail(email)) return { ok: false, error: 'invalid_email' }

  const user = await env.DB.prepare(
    "SELECT id, email, display_name FROM users WHERE email = ? AND status = 'active'",
  )
    .bind(email)
    .first<ResetUser>()
  if (!user) return { ok: true }

  const now = Date.now()
  const latest = await env.DB.prepare(
    'SELECT created_at FROM password_reset_codes WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(user.id)
    .first<{ created_at: string }>()
  if (latest) {
    const elapsed = now - Date.parse(latest.created_at)
    if (elapsed >= 0 && elapsed < PASSWORD_RESET_COOLDOWN_MS) {
      return {
        ok: false,
        error: 'reset_rate_limited',
        retryAfterSeconds: Math.ceil((PASSWORD_RESET_COOLDOWN_MS - elapsed) / 1000),
      }
    }
  }

  const since = new Date(now - 60 * 60 * 1000).toISOString()
  const hourly = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM password_reset_codes WHERE user_id = ? AND created_at >= ?',
  )
    .bind(user.id, since)
    .first<{ count: number }>()
  if ((hourly?.count ?? 0) >= PASSWORD_RESET_HOURLY_LIMIT) {
    return { ok: false, error: 'reset_rate_limited', retryAfterSeconds: 3600 }
  }

  const id = crypto.randomUUID()
  const code = createCode()
  const createdAt = new Date(now).toISOString()
  const expiresAt = new Date(now + PASSWORD_RESET_TTL_MINUTES * 60 * 1000).toISOString()
  await env.DB.batch([
    env.DB.prepare(
      'UPDATE password_reset_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
    ).bind(createdAt, user.id),
    env.DB.prepare(
      `INSERT INTO password_reset_codes
         (id, user_id, email, code_hash, expires_at, used_at, attempts, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 0, ?)`,
    ).bind(id, user.id, user.email, await hashCode(user.id, code), expiresAt, createdAt),
  ])

  const sent = await sendCodeEmail(env, user, code, id)
  return sent ? { ok: true } : { ok: false, error: 'email_send_failed' }
}

export async function resetPasswordWithCode(
  env: Env,
  rawEmail: unknown,
  rawCode: unknown,
  password: unknown,
): Promise<{ ok: boolean; error?: string; retryAfterSeconds?: number }> {
  const email = normalizeEmail(rawEmail)
  const code = typeof rawCode === 'string' ? rawCode.trim() : ''
  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return { ok: false, error: 'invalid_reset_code' }
  }
  if (!isValidPassword(password)) return { ok: false, error: 'invalid_password' }

  const user = await env.DB.prepare(
    "SELECT id, email, display_name FROM users WHERE email = ? AND status = 'active'",
  )
    .bind(email)
    .first<ResetUser>()
  if (!user) return { ok: false, error: 'invalid_reset_code' }

  const row = await env.DB.prepare(
    `SELECT id, code_hash, expires_at, attempts FROM password_reset_codes
      WHERE user_id = ? AND used_at IS NULL
      ORDER BY created_at DESC LIMIT 1`,
  )
    .bind(user.id)
    .first<{ id: string; code_hash: string; expires_at: string; attempts: number }>()
  if (!row) return { ok: false, error: 'invalid_reset_code' }
  if (row.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
    return { ok: false, error: 'reset_code_too_many_attempts' }
  }
  if (Date.parse(row.expires_at) <= Date.now()) {
    return { ok: false, error: 'reset_code_expired' }
  }
  if ((await hashCode(user.id, code)) !== row.code_hash) {
    await env.DB.prepare(
      'UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ?',
    )
      .bind(row.id)
      .run()
    return { ok: false, error: 'invalid_reset_code' }
  }

  const now = new Date().toISOString()
  const passwordHash = await hashPassword(password)
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users
          SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ?
        WHERE id = ?`,
    ).bind(passwordHash, now, now, user.id),
    env.DB.prepare(
      'UPDATE password_reset_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
    ).bind(now, user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
  ])
  return { ok: true }
}
