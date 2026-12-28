export interface Env {
  DB: D1Database
  MEDIA?: R2Bucket
  MEDIA_KV?: KVNamespace
  MEDIA_PUBLIC_ORIGIN?: string
  RESEND_API_KEY?: string
  APP_ORIGIN?: string
  TURNSTILE_SITE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
}
