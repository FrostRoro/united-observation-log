#!/usr/bin/env node
/**
 * 把翻译后的官网条目写入后台“官网抓取”待审列表。
 *
 * 用法：
 *   node scripts/official-push.mjs --raw ingest/incoming/official-YYYYMMDD-HHMMSSZ.json \
 *     --translated ingest/translated/official-YYYYMMDD-HHMMSSZ.json
 *
 * 可选：
 *   --db <D1 database id>   默认使用 production；测试时传 staging id
 *
 * 行为：
 * - 以 raw 文件中的 external_id 为准合并；只插入数据库中不存在的条目。
 * - 以 status = 'pending' 写入，不自动审核、不自动发布。
 * - 每次运行写入一条 ingest_runs 记录。
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const DEFAULT_DB = '31aff899-dcff-40b9-b72b-9c29591846d6'
const FALLBACK_SOURCE = {
  id: 'official_site',
  kind: 'site',
  name: 'KAMITSUBAKI STUDIO 官网',
  url: 'https://kamitsubaki.jp/',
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
const NEWS_CATEGORIES = ['活动', '发行', '公告']

function arg(name) {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1] : undefined
}

const rawFile = arg('raw')
const translatedFile = arg('translated')
const DB_ID = arg('db') || process.env.OFFICIAL_INGEST_DB || DEFAULT_DB

if (!rawFile || !translatedFile) {
  console.error('用法：node scripts/official-push.mjs --raw <raw.json> --translated <translated.json>')
  process.exit(2)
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
    const outFile = path.join(tmpDir, `cf-push-${process.pid}-${Date.now()}-${attempt}.txt`)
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
        throw new Error(`D1 写入失败：${JSON.stringify(blocks[0]?.errors ?? blocks[0]).slice(0, 300)}`)
      }
      return parsed
    }
    lastText = text
    if (attempt < 2) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500)
    }
  }
  throw new Error(`cf d1 query 失败：${lastText.slice(-800)}`)
}

function blocksOf(parsed) {
  return Array.isArray(parsed) ? parsed : [parsed]
}

function sqlValue(value) {
  if (value === null || value === undefined) return 'NULL'
  return `'${String(value).replace(/'/g, "''")}'`
}

function fail(message) {
  throw new Error(message)
}

function requireString(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim()) fail(`${label} 不能为空`)
  const trimmed = value.trim()
  if (maxLength && trimmed.length > maxLength) fail(`${label} 超过 ${maxLength} 字`)
  return trimmed
}

function optionalString(value, label, maxLength) {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string') fail(`${label} 必须是字符串`)
  const trimmed = value.trim()
  if (maxLength && trimmed.length > maxLength) fail(`${label} 超过 ${maxLength} 字`)
  return trimmed
}

function buildPayload(rawItem, translated) {
  const characterTag = translated.character_tag
  if (!CHARACTER_TAGS.includes(characterTag)) {
    fail(`${rawItem.external_id} 的 character_tag 不在允许列表：${characterTag}`)
  }

  if (rawItem.kind === 'news') {
    const category = NEWS_CATEGORIES.includes(translated.category) ? translated.category : '公告'
    return {
      section: 'activity',
      category,
      categoryLabel: category,
      publishedAt: rawItem.published_at,
      characterTag,
    }
  }

  const event = translated.event
  if (!event || typeof event !== 'object') fail(`${rawItem.external_id} 缺少 event 对象`)
  const eventDate = requireString(event.eventDate, `${rawItem.external_id} event.eventDate`, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) fail(`${rawItem.external_id} eventDate 格式应为 YYYY-MM-DD`)
  const startTime = optionalString(event.startTime, `${rawItem.external_id} event.startTime`, 5)
  const endTime = optionalString(event.endTime, `${rawItem.external_id} event.endTime`, 5)
  if (startTime && !/^\d{2}:\d{2}$/.test(startTime)) fail(`${rawItem.external_id} startTime 应为 HH:MM`)
  if (endTime && !/^\d{2}:\d{2}$/.test(endTime)) fail(`${rawItem.external_id} endTime 应为 HH:MM`)
  const mode = event.mode === 'online' ? 'online' : 'offline'
  return {
    title: translated.title,
    description: translated.body,
    category: 'official',
    mode,
    city: optionalString(event.city, `${rawItem.external_id} event.city`, 60),
    venue: optionalString(event.venue, `${rawItem.external_id} event.venue`, 120),
    eventDate,
    startTime,
    endTime,
    timezone: optionalString(event.timezone, `${rawItem.external_id} event.timezone`, 20) || 'JST',
    host:
      optionalString(event.host, `${rawItem.external_id} event.host`, 120) || 'KAMITSUBAKI STUDIO',
    characterTag,
  }
}

function main() {
  const raw = JSON.parse(fs.readFileSync(path.resolve(rawFile), 'utf8'))
  const translated = JSON.parse(fs.readFileSync(path.resolve(translatedFile), 'utf8'))
  if (!raw || !Array.isArray(raw.items)) fail('raw 文件缺少 items 数组')
  if (!translated || !Array.isArray(translated.items)) fail('translated 文件缺少 items 数组')

  const rawByExternalId = new Map(raw.items.map((item) => [item.external_id, item]))
  const fetchedAt = raw.fetched_at || new Date().toISOString()
  const rawSource = raw.source && typeof raw.source === 'object' ? raw.source : {}
  const fallbackSource = {
    id:
      typeof rawSource.key === 'string' && rawSource.key ? rawSource.key : FALLBACK_SOURCE.id,
    kind:
      typeof rawSource.kind === 'string' && rawSource.kind
        ? rawSource.kind
        : FALLBACK_SOURCE.kind,
    name:
      typeof rawSource.name === 'string' && rawSource.name
        ? rawSource.name
        : FALLBACK_SOURCE.name,
    url:
      typeof rawSource.url === 'string' && rawSource.url ? rawSource.url : FALLBACK_SOURCE.url,
  }

  const records = []
  for (const item of translated.items) {
    if (!item || typeof item !== 'object') fail('translated.items 中存在非法条目')
    const rawItem = rawByExternalId.get(item.external_id)
    if (!rawItem) fail(`translated 中的 external_id 不在 raw 文件中：${item.external_id}`)
    if (!['news', 'event'].includes(rawItem.kind)) fail(`未知 kind：${rawItem.kind}`)

    const title = requireString(item.title, `${item.external_id} title`, 300)
    const summary = requireString(item.summary, `${item.external_id} summary`, 1000)
    const body = requireString(item.body, `${item.external_id} body`, 6000)
    if (typeof item.character_tag !== 'string') fail(`${item.external_id} 缺少 character_tag`)
    if (rawItem.kind === 'news' && typeof item.category !== 'string') {
      fail(`${item.external_id} 缺少 category`)
    }

    const payload = buildPayload(rawItem, { ...item, title, body })
    records.push({
      id: rawItem.id,
      external_id: rawItem.external_id,
      kind: rawItem.kind,
      source_url: rawItem.source_url,
      sourceId:
        typeof rawItem.source_id === 'string' && rawItem.source_id
          ? rawItem.source_id
          : fallbackSource.id,
      sourceKind: fallbackSource.kind,
      sourceName:
        typeof rawItem.source_name === 'string' && rawItem.source_name
          ? rawItem.source_name
          : fallbackSource.name,
      sourceProfileUrl:
        typeof rawItem.source_account_url === 'string' && rawItem.source_account_url
          ? rawItem.source_account_url
          : fallbackSource.url,
      original_title: rawItem.original_title || '',
      published_at: rawItem.published_at || fetchedAt,
      category: rawItem.kind === 'news' ? payload.category : item.category || '演出',
      character_tag: item.character_tag,
      title,
      summary,
      body,
      payload,
    })
  }

  const now = new Date().toISOString()
  let created = 0
  let skipped = 0

  // 来源记录（官网与 X 账号可以同时出现在同一批原始文件中）
  const sources = new Map()
  for (const record of records) {
    if (!sources.has(record.sourceId)) {
      sources.set(record.sourceId, {
        kind: record.sourceKind,
        name: record.sourceName,
        url: record.sourceProfileUrl,
      })
    }
  }
  if (sources.size === 0) {
    sources.set(fallbackSource.id, {
      kind: fallbackSource.kind,
      name: fallbackSource.name,
      url: fallbackSource.url,
    })
  }
  for (const [sourceId, source] of sources) {
    runCf(
      `INSERT INTO ingest_sources (id, kind, name, url, enabled, last_fetched_at, created_at, updated_at)
       VALUES (${sqlValue(sourceId)}, ${sqlValue(source.kind)}, ${sqlValue(source.name)}, ${sqlValue(source.url)}, 1, ${sqlValue(fetchedAt)}, ${sqlValue(now)}, ${sqlValue(now)})
       ON CONFLICT(id) DO UPDATE SET
         kind = excluded.kind,
         name = excluded.name,
         url = excluded.url,
         enabled = 1,
         last_fetched_at = excluded.last_fetched_at,
         updated_at = excluded.updated_at`,
    )
  }

  const createdBySource = new Map()
  const fetchedBySource = new Map()
  for (const record of records) {
    fetchedBySource.set(record.sourceId, (fetchedBySource.get(record.sourceId) || 0) + 1)
  }
  for (const record of records) {
    const sql = `INSERT OR IGNORE INTO ingest_items
      (id, source_id, external_id, kind, source_name, source_url, title, summary, body,
       original_title, published_at, category, character_tag, payload, status, fetched_at,
       created_at, updated_at)
      VALUES (
        ${sqlValue(record.id)}, ${sqlValue(record.sourceId)}, ${sqlValue(record.external_id)},
        ${sqlValue(record.kind)}, ${sqlValue(record.sourceName)}, ${sqlValue(record.source_url)},
        ${sqlValue(record.title)}, ${sqlValue(record.summary)}, ${sqlValue(record.body)},
        ${sqlValue(record.original_title)}, ${sqlValue(record.published_at)},
        ${sqlValue(record.category)}, ${sqlValue(record.character_tag)},
        ${sqlValue(JSON.stringify(record.payload))}, 'pending', ${sqlValue(fetchedAt)},
        ${sqlValue(now)}, ${sqlValue(now)}
      )`
    const result = runCf(sql)
    const meta = blocksOf(result)[0]?.meta
    if (meta && typeof meta.changes === 'number') {
      if (meta.changes > 0) {
        created += 1
        createdBySource.set(record.sourceId, (createdBySource.get(record.sourceId) || 0) + 1)
      } else {
        skipped += 1
      }
    } else {
      created += 1
      createdBySource.set(record.sourceId, (createdBySource.get(record.sourceId) || 0) + 1)
    }
    console.log(`已写入待审：${record.external_id} ${record.title}`)
  }

  const runIds = []
  let runIndex = 0
  for (const [sourceId] of sources) {
    const runId = `ingest-${now.replace(/[-:]/g, '')}-${runIndex}-${Math.random().toString(36).slice(2, 8)}`
    runIds.push(runId)
    runCf(
      `INSERT INTO ingest_runs (id, source_id, started_at, finished_at, status, fetched_count, created_count, error)
       VALUES (${sqlValue(runId)}, ${sqlValue(sourceId)}, ${sqlValue(fetchedAt)}, ${sqlValue(new Date().toISOString())}, 'success', ${fetchedBySource.get(sourceId) || 0}, ${createdBySource.get(sourceId) || 0}, NULL)`,
    )
    runIndex += 1
  }

  const sourceIds = [...sources.keys()]
  const pending =
    blocksOf(
      runCf(
        `SELECT kind, COUNT(*) AS n FROM ingest_items
          WHERE source_id IN (${sourceIds.map((sourceId) => sqlValue(sourceId)).join(', ')})
            AND status = 'pending'
          GROUP BY kind`,
      ),
    )[0]?.results ?? []
  const pendingCounts = { news: 0, event: 0 }
  for (const row of pending) {
    if (row.kind === 'news' || row.kind === 'event') pendingCounts[row.kind] = row.n
  }

  console.log(
    JSON.stringify(
      {
        created,
        skipped,
        pending: { news: pendingCounts.news, events: pendingCounts.event },
        rawFile: path.resolve(rawFile),
        translatedFile: path.resolve(translatedFile),
        runId: runIds[0] || null,
        runIds,
        db: DB_ID,
      },
      null,
      2,
    ),
  )
}

try {
  main()
} catch (error) {
  console.error(error?.stack ?? String(error))
  process.exit(1)
}
