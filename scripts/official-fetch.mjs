#!/usr/bin/env node
/**
 * 神椿官网增量抓取（只读站点 + 只读数据库去重）
 *
 * 输出：ingest/incoming/official-<UTC 时间>.json
 * 该文件只包含已经存在于入库表之外的官网条目，供人工/智能体翻译后再入库。
 *
 * 用法：
 *   node scripts/official-fetch.mjs
 *
 * 可用环境变量覆盖数据库：
 *   OFFICIAL_INGEST_DB=<production D1 id>
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const BASE = 'https://kamitsubaki.jp'
const SOURCE = {
  key: 'official_site',
  name: 'KAMITSUBAKI STUDIO 官网',
  url: `${BASE}/`,
}
const DB_ID = process.env.OFFICIAL_INGEST_DB || '31aff899-dcff-40b9-b72b-9c29591846d6'
const USER_AGENT = 'Mozilla/5.0 (compatible; UnitedObservationLogBot/1.0; +https://log.unitedobs.com)'
const NEWS_PAGE_COUNT = 2
const NEWS_MAX_AGE_DAYS = 45
const EVENT_PAGE_COUNT = 2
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
    const outFile = path.join(tmpDir, `cf-query-${process.pid}-${Date.now()}-${attempt}.txt`)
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
  const rows = []
  for (const block of blocks) {
    if (block && block.success === false) {
      throw new Error(`D1 查询失败：${JSON.stringify(block.errors ?? block).slice(0, 300)}`)
    }
    if (Array.isArray(block?.results)) rows.push(...block.results)
  }
  return rows
}

function decodeEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&hellip;/g, '…')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&')
}

function textOf(html) {
  if (!html) return ''
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .trim()
}

function stripBody(html) {
  if (!html) return ''
  let value = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<span class="image">[\s\S]*?<\/span>/gi, '')
    .replace(/<figure[\s\S]*?<\/figure>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|li|div|tr|section)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
  value = decodeEntities(value)
  return value
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

function extractContentBody(html) {
  const marker = '<div class="content_body">'
  const start = html.indexOf(marker)
  if (start === -1) return ''
  let index = start + marker.length
  let depth = 1
  while (index < html.length && depth > 0) {
    const nextOpen = html.indexOf('<div', index)
    const nextClose = html.indexOf('</div>', index)
    if (nextClose === -1) break
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1
      index = nextOpen + 4
    } else {
      depth -= 1
      index = nextClose + 6
    }
  }
  return html.slice(start + marker.length, Math.max(start + marker.length, index - 6))
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function parseDateParts(text) {
  const match = String(text).match(/(\d{4})\.(\d{1,2})\.(\d{1,2})/)
  if (!match) return null
  return `${match[1]}-${pad2(match[2])}-${pad2(match[3])}`
}

function parseList(html, kind) {
  const itemPattern =
    kind === 'news' ? /<li class="news">([\s\S]*?)<\/li>/g : /<li class="event">([\s\S]*?)<\/li>/g
  const items = []
  for (const match of html.matchAll(itemPattern)) {
    const block = match[1]
    const href = block.match(/href="(https:\/\/kamitsubaki\.jp\/(?:news|event)\/[^"]+)"/)?.[1]
    if (!href) continue
    const idMatch = href.match(/\/(\d+)\/$/)
    if (!idMatch) continue
    const dateText = textOf(block.match(/<span class="date">([\s\S]*?)<\/span>/)?.[1] ?? '')
    const title = textOf(block.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/)?.[1] ?? '')
    const categoryBlock = block.match(/<span class="category">([\s\S]*?)<\/span>\s*<h[23]/)?.[1] ?? ''
    const categories = [...categoryBlock.matchAll(/<span>([\s\S]*?)<\/span>/g)]
      .map((entry) => textOf(entry[1]))
      .filter(Boolean)
    const artists = [...block.matchAll(/<span class="artist">([\s\S]*?)<\/span>/g)]
      .map((entry) => textOf(entry[1]).replace(/^#/, '').trim())
      .filter(Boolean)
    const place = textOf(block.match(/<span class="place">([\s\S]*?)<\/span>/)?.[1] ?? '').replace(
      /^@/,
      '',
    )
    const externalId = `${kind}:${idMatch[1]}`
    let eventDate = null
    if (kind === 'event') {
      const urlDate = href.match(/\/event\/(\d{4})\/(\d{1,2})\/(\d{1,2})\//)
      if (urlDate) eventDate = `${urlDate[1]}-${pad2(urlDate[2])}-${pad2(urlDate[3])}`
    }
    items.push({
      external_id: externalId,
      kind,
      source_url: href,
      original_title: title,
      date_text: dateText,
      published_date: kind === 'news' ? parseDateParts(dateText) : null,
      event_date: eventDate,
      source_categories: categories,
      source_artists: artists,
      venue: place,
    })
  }
  return items
}

function suggestNewsCategory(categories) {
  if (categories.includes('LIVE/EVENT')) return '活动'
  if (categories.includes('RELEASE')) return '发行'
  return '公告'
}

function suggestCharacterTag(artists) {
  if (artists.length === 1 && CHARACTER_TAGS.includes(artists[0])) return artists[0]
  return '综合'
}

async function fetchText(url) {
  let lastError
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(45000),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.text()
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)))
    }
  }
  throw new Error(`抓取失败 ${url}：${lastError?.message ?? 'unknown error'}`)
}

function todayInShanghai() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

async function main() {
  const fetchedAt = new Date().toISOString()
  const newsCutoff = new Date(Date.now() - NEWS_MAX_AGE_DAYS * 86400000).toISOString().slice(0, 10)
  const today = todayInShanghai()
  // 仅用于排查解析结果，默认不忽略数据库去重。
  const includeExisting = process.argv.includes('--all')

  const existingRows = includeExisting
    ? []
    : rowsOf(runCf("SELECT external_id FROM ingest_items WHERE source_id = 'official_site'"))
  const existingIds = new Set(existingRows.map((row) => row.external_id))

  const newsEntries = []
  for (let page = 1; page <= NEWS_PAGE_COUNT; page += 1) {
    const url = page === 1 ? `${BASE}/news/` : `${BASE}/news/page/${page}/`
    const html = await fetchText(url)
    const entries = parseList(html, 'news')
    if (entries.length === 0) break
    newsEntries.push(...entries)
  }

  const eventEntries = []
  for (let page = 1; page <= EVENT_PAGE_COUNT; page += 1) {
    const url = page === 1 ? `${BASE}/event/` : `${BASE}/event/page/${page}/`
    let html
    try {
      html = await fetchText(url)
    } catch (error) {
      if (page > 1) break
      throw error
    }
    const entries = parseList(html, 'event')
    if (entries.length === 0) break
    eventEntries.push(...entries)
  }

  const seen = new Set()
  const candidates = []
  for (const entry of newsEntries) {
    if (seen.has(entry.external_id) || existingIds.has(entry.external_id)) continue
    seen.add(entry.external_id)
    if (!entry.published_date || entry.published_date < newsCutoff) continue
    candidates.push(entry)
  }
  for (const entry of eventEntries) {
    if (seen.has(entry.external_id) || existingIds.has(entry.external_id)) continue
    seen.add(entry.external_id)
    if (entry.event_date && entry.event_date < today) continue
    candidates.push(entry)
  }

  const items = []
  for (const entry of candidates) {
    const detailHtml = await fetchText(entry.source_url)
    const bodyText = stripBody(extractContentBody(detailHtml))
    if (!bodyText) throw new Error(`详情页没有正文：${entry.source_url}`)

    const numericId = entry.external_id.split(':')[1]
    const item = {
      id: `official-${entry.kind}-${numericId}`,
      external_id: entry.external_id,
      kind: entry.kind,
      source_url: entry.source_url,
      original_title: entry.original_title,
      published_at:
        entry.kind === 'news' ? `${entry.published_date}T00:00:00.000Z` : fetchedAt,
      date_text: entry.date_text,
      event_date: entry.event_date,
      source_categories: entry.source_categories,
      source_artists: entry.source_artists,
      venue: entry.venue,
      suggested_category:
        entry.kind === 'news' ? suggestNewsCategory(entry.source_categories) : '演出',
      suggested_character_tag: suggestCharacterTag(entry.source_artists),
      source_text: bodyText.slice(0, 6000),
    }
    if (entry.kind === 'event') {
      const start = bodyText.match(/開演[^0-9]{0,8}(\d{1,2})\s*[:：]\s*(\d{2})/)
      const doors = bodyText.match(/開場[^0-9]{0,8}(\d{1,2})\s*[:：]\s*(\d{2})/)
      item.hints = {
        start_time: start ? `${pad2(start[1])}:${start[2]}` : '',
        doors_time: doors ? `${pad2(doors[1])}:${doors[2]}` : '',
        address: bodyText.match(/〒\s*\d{3}-\d{4}[^\n]{0,80}/)?.[0] ?? '',
        has_stream: /オンライン|配信|YouTube|生配信|ストリーミング/.test(bodyText),
      }
    }
    items.push(item)
  }

  const result = {
    source: SOURCE,
    fetched_at: fetchedAt,
    scanned: {
      news_pages: NEWS_PAGE_COUNT,
      event_pages: EVENT_PAGE_COUNT,
      news_cutoff: newsCutoff,
      events_from: today,
    },
    items,
  }

  if (items.length === 0) {
    console.log(JSON.stringify({ newCount: 0, news: 0, events: 0, file: null }, null, 2))
    return
  }

  const outDir = path.join(repoRoot, 'ingest', 'incoming')
  fs.mkdirSync(outDir, { recursive: true })
  const stamp = fetchedAt.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').replace('T', '-')
  const outFile = path.join(outDir, `official-${stamp}.json`)
  fs.writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`, 'utf8')

  const newsCount = items.filter((item) => item.kind === 'news').length
  console.log(
    JSON.stringify(
      {
        newCount: items.length,
        news: newsCount,
        events: items.length - newsCount,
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
