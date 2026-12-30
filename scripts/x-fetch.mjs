#!/usr/bin/env node
/**
 * X（推特）官方账号增量抓取（只读 + 只读数据库去重）
 *
 * 使用 @the-convocation/twitter-scraper 的访客时间线接口，不需要登录或 API key。
 * 输出：ingest/incoming/x-<UTC 时间>.json
 * 原始条目供人工/智能体翻译后再通过 scripts/official-push.mjs 入库。
 *
 * 用法：
 *   node scripts/x-fetch.mjs
 *
 * 可用环境变量：
 *   X_ACCOUNTS=account1,account2   覆盖 ingest/x-accounts.json 中的启用账号
 *   X_ACCOUNT_LIMIT=5              每个账号抓取的最近推文数（1-20）
 *   X_MAX_AGE_DAYS=180             只保留最近 N 天内的推文
 *   X_INGEST_DB=<D1 id>            用于去重查询的 D1 数据库
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ErrorRateLimitStrategy, Scraper } from '@the-convocation/twitter-scraper'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const DB_ID =
  process.env.X_INGEST_DB ||
  process.env.OFFICIAL_INGEST_DB ||
  '31aff899-dcff-40b9-b72b-9c29591846d6'
const ACCOUNTS_FILE = path.join(repoRoot, 'ingest', 'x-accounts.json')
const SOURCE = {
  key: 'x_official',
  name: 'X 官方账号',
  url: 'https://x.com/',
  kind: 'x',
}
const CHARACTER_TAGS = [
  '花譜',
  '理芽',
  '春猿火',
  'ヰ世界情緒',
  '幸祜',
  '佳鏡院',
  '御莉姫',
  '硝子宮',
  '美古途',
  '夕凪機',
  '氷夏至',
  '存流',
  '明透',
  'CIEL',
  'Sooda',
  'CHINO',
  'MYU',
  'NEFFY',
  'RARA',
  'VITTE',
  '其他',
  '综合',
]
const ACCOUNT_LIMIT = clampInt(process.env.X_ACCOUNT_LIMIT, 5, 1, 20)
const MAX_AGE_DAYS = clampInt(process.env.X_MAX_AGE_DAYS, 180, 1, 3650)

function clampInt(value, fallback, min, max) {
  if (value === undefined || value === '') return fallback
  const parsed = Number.parseInt(String(value), 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, parsed))
}

function resolveCfJs() {
  const candidates = [
    process.env.CF_CLI_JS,
    path.join(repoRoot, 'node_modules', 'cf', 'bin', 'cf'),
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate
  }
  const globalBase = path.join(process.env.LOCALAPPDATA || '', 'pnpm', 'global', 'v11')
  if (fs.existsSync(globalBase)) {
    for (const dir of fs.readdirSync(globalBase)) {
      const candidate = path.join(globalBase, dir, 'node_modules', 'cf', 'bin', 'cf')
      if (fs.existsSync(candidate)) return candidate
    }
  }
  throw new Error('找不到 cf CLI：请确认项目依赖已安装或设置 CF_CLI_JS')
}

function parseCfJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    const start = text.indexOf('[')
    const end = text.lastIndexOf(']')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1))
      } catch {
        // fall through
      }
    }
    throw new Error(`无法解析 cf 输出：${text.slice(0, 300)}`)
  }
}

function runCf(sql) {
  const cfJs = resolveCfJs()
  const tmpDir = path.join(repoRoot, '.tmp')
  fs.mkdirSync(tmpDir, { recursive: true })
  let lastText = ''
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const outFile = path.join(tmpDir, `cf-x-query-${process.pid}-${Date.now()}-${attempt}.txt`)
    const fd = fs.openSync(outFile, 'w')
    let result
    try {
      result = spawnSync(process.execPath, [cfJs, 'd1', 'query', DB_ID, '--sql', sql], {
        cwd: repoRoot,
        stdio: ['ignore', fd, fd],
        windowsHide: true,
      })
    } finally {
      fs.closeSync(fd)
    }
    const text = fs.readFileSync(outFile, 'utf8').trim()
    fs.rmSync(outFile, { force: true })
    if (result.error) throw result.error
    if (result.status === 0) {
      const parsed = parseCfJson(text)
      const blocks = Array.isArray(parsed) ? parsed : [parsed]
      if (blocks.some((block) => block && block.success === false)) {
        throw new Error(`D1 查询失败：${JSON.stringify(blocks[0]?.errors ?? blocks[0]).slice(0, 300)}`)
      }
      return parsed
    }
    lastText = text
    if (attempt < 2) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500)
    }
  }
  throw new Error(`cf d1 query 失败：${lastText.slice(-600)}`)
}

function rowsOf(parsed) {
  const blocks = Array.isArray(parsed) ? parsed : [parsed]
  for (const block of blocks) {
    if (Array.isArray(block?.results)) return block.results
  }
  return []
}

function normalizeUsername(value) {
  return String(value || '').trim().replace(/^@/, '')
}

async function loadAccounts() {
  if (process.env.X_ACCOUNTS) {
    const usernames = process.env.X_ACCOUNTS.split(',')
      .map(normalizeUsername)
      .filter(Boolean)
    return [...new Set(usernames.map((username) => username.toLowerCase()))].map((username) => ({
      username,
      name: username,
      enabled: true,
    }))
  }

  try {
    const rows = rowsOf(
      runCf(
        'SELECT username, display_name, enabled FROM x_ingest_accounts WHERE enabled = 1 ORDER BY username',
      ),
    )
    return rows
      .map((row) => {
        const username = normalizeUsername(row.username)
        if (!username) return null
        return {
          username,
          name: typeof row.display_name === 'string' && row.display_name ? row.display_name : username,
          enabled: true,
        }
      })
      .filter(Boolean)
  } catch (error) {
    console.error(
      `x_ingest_accounts 读取失败，回退到 ingest/x-accounts.json：${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }

  const file = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'))
  const rows = Array.isArray(file?.accounts) ? file.accounts : []
  const seen = new Set()
  const accounts = []
  for (const row of rows) {
    if (!row || row.enabled === false) continue
    const username = normalizeUsername(row.username)
    if (!username) continue
    const key = username.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    accounts.push({
      username,
      name: typeof row.name === 'string' ? row.name : username,
      enabled: true,
    })
  }
  return accounts
}

function suggestCharacterTag(text) {
  const matched = CHARACTER_TAGS.filter(
    (tag) => tag !== '其他' && tag !== '综合' && text.includes(tag),
  )
  return matched.length === 1 ? matched[0] : '综合'
}

function tweetText(tweet) {
  let text = typeof tweet.text === 'string' ? tweet.text.trim() : ''
  const quoted = tweet.quotedStatus
  if (quoted && typeof quoted.text === 'string' && quoted.text.trim()) {
    const quotedUser = quoted.username ? `@${quoted.username}` : '引用推文'
    text += `\n\n[引用 ${quotedUser}]\n${quoted.text.trim()}`
  }
  return text
}

function tweetUrl(tweet, username) {
  if (typeof tweet.permanentUrl === 'string' && /^https?:\/\//.test(tweet.permanentUrl)) {
    return tweet.permanentUrl
  }
  return `https://x.com/${username}/status/${tweet.id}`
}

function toIsoDate(tweet, fallback) {
  if (tweet.timeParsed instanceof Date && !Number.isNaN(tweet.timeParsed.getTime())) {
    return tweet.timeParsed.toISOString()
  }
  if (tweet.timeParsed) {
    const parsed = new Date(tweet.timeParsed)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString()
  }
  return fallback
}

async function main() {
  const fetchedAt = new Date().toISOString()
  const cutoff = new Date(Date.now() - MAX_AGE_DAYS * 86400000).toISOString()
  const accounts = await loadAccounts()
  if (accounts.length === 0) {
    throw new Error('没有启用的 X 账号：请检查 ingest/x-accounts.json 或 X_ACCOUNTS')
  }

  const includeExisting = process.argv.includes('--all')
  const existingRows = includeExisting
    ? []
    : rowsOf(runCf("SELECT external_id FROM ingest_items WHERE external_id LIKE 'x:%'"))
  const existingIds = new Set(existingRows.map((row) => row.external_id))

  const scraper = new Scraper({
    rateLimitStrategy: new ErrorRateLimitStrategy(),
    fetch: (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(30000) }),
  })
  const items = []
  const seen = new Set()
  const errors = []
  const scannedAccounts = []

  for (const [index, account] of accounts.entries()) {
    let fetched = 0
    try {
      for await (const tweet of scraper.getTweets(account.username, ACCOUNT_LIMIT)) {
        fetched += 1
        if (!tweet?.id || tweet.isRetweet) continue
        const publishedAt = toIsoDate(tweet, fetchedAt)
        if (publishedAt < cutoff) continue
        const externalId = `x:${tweet.id}`
        if (!includeExisting && existingIds.has(externalId)) continue
        if (seen.has(externalId)) continue

        const text = tweetText(tweet)
        if (!text) continue
        seen.add(externalId)

        const firstLine =
          text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .find(Boolean) || `X @${account.username} 的推文`
        items.push({
          id: `x-${tweet.id}`,
          external_id: externalId,
          kind: 'news',
          source_id: `x_${account.username.toLowerCase()}`,
          source_name: `X @${account.username}`,
          source_account_url: `https://x.com/${account.username}`,
          source_url: tweetUrl(tweet, account.username),
          original_title: Array.from(firstLine).slice(0, 120).join(''),
          published_at: publishedAt,
          suggested_category: '公告',
          suggested_character_tag: suggestCharacterTag(text),
          source_text: text.slice(0, 6000),
          account: account.name,
          is_reply: Boolean(tweet.isReply),
          quoted_status_id: tweet.quotedStatusId || null,
          metrics: {
            likes: tweet.likes ?? 0,
            retweets: tweet.retweets ?? 0,
            replies: tweet.replies ?? 0,
            views: tweet.views ?? null,
          },
        })
      }
      scannedAccounts.push({ username: account.username, fetched })
    } catch (error) {
      errors.push({
        username: account.username,
        error: error instanceof Error ? error.message : String(error),
      })
    }
    if (index < accounts.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1200))
    }
  }

  const result = {
    source: SOURCE,
    fetched_at: fetchedAt,
    scanned: {
      accounts: scannedAccounts,
      account_limit: ACCOUNT_LIMIT,
      max_age_days: MAX_AGE_DAYS,
      since: cutoff,
    },
    errors,
    items,
  }

  if (items.length === 0) {
    console.log(
      JSON.stringify(
        {
          newCount: 0,
          tweets: 0,
          file: null,
          accounts: accounts.length,
          errors,
        },
        null,
        2,
      ),
    )
    if (errors.length === accounts.length) process.exitCode = 1
    return
  }

  const outDir = path.join(repoRoot, 'ingest', 'incoming')
  fs.mkdirSync(outDir, { recursive: true })
  const stamp = fetchedAt.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').replace('T', '-')
  const outFile = path.join(outDir, `x-${stamp}.json`)
  fs.writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`, 'utf8')

  console.log(
    JSON.stringify(
      {
        newCount: items.length,
        tweets: items.length,
        accounts: accounts.length,
        errors,
        file: outFile,
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error?.stack ?? String(error))
  process.exit(1)
})
