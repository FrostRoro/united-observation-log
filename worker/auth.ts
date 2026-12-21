import { getCookie } from './http'
import type { Env } from './env'

export const SESSION_COOKIE = 'obs_session'
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const PBKDF2_ITERATIONS = 100_000

export type UserRole = 'user' | 'moderator' | 'admin'

export interface UserRow {
  id: string
  display_name: string
  email: string | null
  password_hash: string | null
  avatar_url: string | null
  role: UserRole
  status: string
  email_verified_at: string | null
  created_at: string
  updated_at: string
}

export interface PublicUser {
  uid: string
  displayName: string
  email: string | null
  emailVerified: boolean
  avatarUrl: string | null
  role: UserRole
  createdAt: string
}

export interface IdentityRow {
  provider: string
  email: string | null
  created_at: string
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    uid: `#${row.id}`,
    displayName: row.display_name,
    email: row.email,
    emailVerified: row.email_verified_at !== null,
    avatarUrl: row.avatar_url,
    role: row.role,
    createdAt: row.created_at,
  }
}

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 8 && password.length <= 128
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

async function derivePassword(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derivePassword(password, salt)
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false
  const iterations = Number(parts[1])
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 1_000_000) return false
  try {
    const salt = base64ToBytes(parts[2])
    const expected = base64ToBytes(parts[3])
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    )
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      keyMaterial,
      expected.length * 8,
    )
    const actual = new Uint8Array(bits)
    if (actual.length !== expected.length) return false
    let diff = 0
    for (let i = 0; i < actual.length; i += 1) diff |= actual[i] ^ expected[i]
    return diff === 0
  } catch {
    return false
  }
}

async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return bytesToBase64Url(new Uint8Array(digest))
}

export async function createSession(env: Env, userId: string): Promise<string> {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)))
  const id = await hashSessionToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()
  await env.DB.prepare(
    'INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)',
  )
    .bind(id, userId, expiresAt)
    .run()
  return token
}

export function sessionCookie(request: Request, token: string, maxAgeSeconds: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`
}

export function clearedSessionCookie(request: Request): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
}

export async function getSessionUser(request: Request, env: Env): Promise<UserRow | null> {
  const token = getCookie(request, SESSION_COOKIE)
  if (!token) return null
  const id = await hashSessionToken(token)
  const row = await env.DB.prepare(
    `SELECT u.id, u.display_name, u.email, u.password_hash, u.avatar_url,
            u.role, u.status, u.email_verified_at, u.created_at, u.updated_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = ?`,
  )
    .bind(id)
    .first<UserRow & { expires_at: string }>()
  if (!row) return null
  if (row.expires_at <= new Date().toISOString()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
    return null
  }
  if (row.status !== 'active') return null
  return row
}

export async function deleteSession(request: Request, env: Env): Promise<void> {
  const token = getCookie(request, SESSION_COOKIE)
  if (!token) return
  const id = await hashSessionToken(token)
  await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
}

export function isAdmin(user: UserRow): boolean {
  return user.role === 'admin' || user.role === 'moderator'
}
