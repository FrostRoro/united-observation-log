#!/usr/bin/env node
/**
 * GitHub component sourcing helper.
 *
 * Usage:
 *   node scripts/github-search.mjs "browser image compression"
 *   node scripts/github-search.mjs "react calendar" --limit 15
 *   node scripts/github-search.mjs "react admin" --language TypeScript
 *
 * Optional environment variable:
 *   GITHUB_TOKEN=...   raises GitHub API rate limits
 */

const args = process.argv.slice(2)
let limit = 10
let language = ''
const queryParts = []

for (let index = 0; index < args.length; index += 1) {
  const value = args[index]
  if (value === '--limit') {
    limit = Math.max(1, Math.min(30, Number(args[index + 1]) || 10))
    index += 1
  } else if (value === '--language') {
    language = args[index + 1] || ''
    index += 1
  } else {
    queryParts.push(value)
  }
}

const query = queryParts.join(' ').trim()
if (!query) {
  console.error('Usage: node scripts/github-search.mjs "<keywords>" [--limit N] [--language TypeScript]')
  process.exit(1)
}

const q = language ? `${query} language:${language}` : query
const url = new URL('https://api.github.com/search/repositories')
url.searchParams.set('q', q)
url.searchParams.set('sort', 'stars')
url.searchParams.set('order', 'desc')
url.searchParams.set('per_page', String(limit))

const headers = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'united-observation-log-sourcing',
  'X-GitHub-Api-Version': '2022-11-28',
}
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

const response = await fetch(url, { headers })
if (!response.ok) {
  console.error(`GitHub API ${response.status}: ${(await response.text()).slice(0, 300)}`)
  process.exit(1)
}

const payload = await response.json()
const rows = (payload.items ?? []).map((repo) => ({
  repo: repo.full_name,
  stars: repo.stargazers_count,
  license: repo.license?.spdx_id ?? 'NOASSERTION',
  pushed: repo.pushed_at?.slice(0, 10) ?? '',
  issues: repo.open_issues_count,
  archived: repo.archived ? 'yes' : '',
  description: (repo.description ?? '').replace(/\s+/g, ' ').slice(0, 100),
  url: repo.html_url,
}))

if (rows.length === 0) {
  console.log('No repositories found.')
  process.exit(0)
}

console.log(`GitHub search: ${q} (top ${rows.length}, sorted by stars)\n`)
for (const row of rows) {
  console.log(`${row.repo}`)
  console.log(`  ★ ${row.stars}  license: ${row.license}  last push: ${row.pushed}  issues: ${row.issues}${row.archived ? '  ARCHIVED' : ''}`)
  console.log(`  ${row.description}`)
  console.log(`  ${row.url}`)
}

console.log('\n下一步：核对最新 release、许可证、依赖体积、维护状态和与当前架构/视觉的匹配度，并记录到 docs/OPEN_SOURCE_DECISIONS.md。')
