export interface Env {
  DB: D1Database
  MEDIA?: R2Bucket
  MEDIA_KV?: KVNamespace
  RESEND_API_KEY?: string
  APP_ORIGIN?: string
}
