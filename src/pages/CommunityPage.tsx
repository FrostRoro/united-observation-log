import { useState } from 'react'
import { CharacterFilter } from '../components/CharacterPicker'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { NewsSubmitSheet } from '../components/SubmissionSheet'
import { useCollection } from '../lib/useCollection'
import type { NewsItem } from '../types'

function shortDate(value: string): string {
  return value.slice(5, 10).replace('-', '.')
}

export function CommunityPage() {
  const [characterFilter, setCharacterFilter] = useState('all')
  const { status, items } = useCollection<NewsItem>('/api/v1/news?section=community')
  const [submitOpen, setSubmitOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const filteredItems = items.filter(
    (item) => characterFilter === 'all' || (item.character_tag || '综合') === characterFilter,
  )

  return (
    <section className="page community-page">
      <PageHeader eyebrow="COMMUNITY" title="动态" />

      <section className="news-cta">
        <div>
          <p className="page-eyebrow">COMMUNITY POSTS</p>
          <h2>分享你的观测日常</h2>
        </div>
        <button type="button" className="primary-button news-cta-button" onClick={() => setSubmitOpen(true)}>
          投稿动态
        </button>
      </section>
      {notice && (
        <p className="form-success news-notice" role="status">
          {notice}
        </p>
      )}

      <div className="page-filter-row">
        <CharacterFilter value={characterFilter} onChange={setCharacterFilter} />
      </div>

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="news" title="暂时无法读取" />}

      {status === 'ready' && filteredItems.length === 0 && (
        <EmptyState icon="news" title="还没有动态" />
      )}

      {status === 'ready' && filteredItems.length > 0 && (
        <div className="simple-list news-list">
          {filteredItems.map((item) => (
            <a className="simple-card news-card" href={`#news/${encodeURIComponent(item.id)}`} key={item.id}>
              {item.cover_url && <img className="news-card-cover" src={item.cover_url} alt="" loading="lazy" />}
              <div>
                <span className="event-tags">
                  <span className="tag tag--fan">{item.category}</span>
                  <span className="tag tag--character">{item.character_tag || '综合'}</span>
                  {item.pinned === 1 && <span className="tag tag--today">置顶</span>}
                </span>
                <h2>{item.title}</h2>
                <p>{item.excerpt || item.source}</p>
                <small>
                  {item.source || '联合观测日志'} · {shortDate(item.published_at)}
                </small>
              </div>
            </a>
          ))}
        </div>
      )}

      {submitOpen && (
        <NewsSubmitSheet
          onClose={() => setSubmitOpen(false)}
          onSubmitted={(message) => {
            setSubmitOpen(false)
            setNotice(message)
          }}
        />
      )}
    </section>
  )
}
