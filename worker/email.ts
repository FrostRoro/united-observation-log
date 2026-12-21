import { Resend } from 'resend'
import type { Env } from './env'

const VERIFICATION_TEMPLATE_ID = 'd22d92d5-0907-491e-b346-34a965d6efc9'
const SITE_URL_FALLBACK = 'https://log.unitedobs.com'

export const VERIFICATION_TTL_HOURS = 24
export const VERIFICATION_TTL_MS = VERIFICATION_TTL_HOURS * 60 * 60 * 1000

interface VerificationRecipient {
  id: string
  email: string | null
  display_name: string
}

export interface VerificationToken {
  id: string
  token: string
  expiresAt: string
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function createVerificationToken(env: Env, userId: string): Promise<VerificationToken> {
  const now = new Date()
  const nowIso = now.toISOString()
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MS).toISOString()
  const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
  const tokenHash = await sha256Hex(token)
  const id = crypto.randomUUID()

  await env.DB.batch([
    env.DB.prepare(
      'UPDATE email_verification_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
    ).bind(nowIso, userId),
    env.DB.prepare(
      `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    ).bind(id, userId, tokenHash, expiresAt, nowIso),
  ])

  return { id, token, expiresAt }
}

export function verificationUrl(env: Env, token: string): string {
  const base = (env.APP_ORIGIN ?? SITE_URL_FALLBACK).replace(/\/$/, '')
  return `${base}/api/v1/auth/verify-email?token=${encodeURIComponent(token)}`
}

export async function lastVerificationEmailAt(env: Env, userId: string): Promise<string | null> {
  const row = await env.DB.prepare(
    'SELECT created_at FROM email_verification_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(userId)
    .first<{ created_at: string }>()
  return row?.created_at ?? null
}

export async function verificationEmailsInLastHour(env: Env, userId: string): Promise<number> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM email_verification_tokens WHERE user_id = ? AND created_at >= ?',
  )
    .bind(userId, since)
    .first<{ count: number }>()
  return row?.count ?? 0
}

export async function sendVerificationEmail(
  env: Env,
  user: VerificationRecipient,
  tokenId: string,
  verifyUrl: string,
): Promise<boolean> {
  if (!env.RESEND_API_KEY || !user.email) return false

  const resend = new Resend(env.RESEND_API_KEY)

  try {
    const { data, error } = await resend.emails.send(
      {
        to: [user.email],
        template: {
          id: VERIFICATION_TEMPLATE_ID,
          variables: {
            DISPLAY_NAME: user.display_name,
            VERIFY_URL: verifyUrl,
            EXPIRES_HOURS: VERIFICATION_TTL_HOURS,
          },
        },
      },
      { idempotencyKey: `email-verification/${tokenId}` },
    )

    if (error) {
      console.error('verification email failed', {
        userId: user.id,
        name: error.name,
        message: error.message,
      })
      return false
    }

    console.log('verification email sent', { userId: user.id, emailId: data?.id })
    return true
  } catch (error) {
    console.error('verification email request failed', {
      userId: user.id,
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

export async function issueVerificationEmail(
  env: Env,
  user: VerificationRecipient,
): Promise<boolean> {
  if (!user.email || !env.RESEND_API_KEY) return false

  try {
    const token = await createVerificationToken(env, user.id)
    return await sendVerificationEmail(env, user, token.id, verificationUrl(env, token.token))
  } catch (error) {
    console.error('verification email issue failed', {
      userId: user.id,
      message: error instanceof Error ? error.message : String(error),
    })
    return false
  }
}

export async function verifyEmailToken(
  env: Env,
  token: string,
): Promise<'verified' | 'expired' | 'invalid'> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return 'invalid'
  const tokenHash = await sha256Hex(token)
  const now = new Date().toISOString()
  const row = await env.DB.prepare(
    `SELECT id, user_id, expires_at, used_at
       FROM email_verification_tokens
      WHERE token_hash = ?`,
  )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; expires_at: string; used_at: string | null }>()

  if (!row || row.used_at) return 'invalid'
  if (row.expires_at <= now) return 'expired'

  await env.DB.batch([
    env.DB.prepare('UPDATE email_verification_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
    env.DB.prepare(
      'UPDATE email_verification_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
    ).bind(now, row.user_id),
    env.DB.prepare(
      'UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?',
    ).bind(now, now, row.user_id),
  ])

  return 'verified'
}
