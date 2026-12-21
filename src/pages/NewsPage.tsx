import { useState } from 'react'
import { CharacterFilter } from '../components/CharacterPicker'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { NewsSubmitSheet } from '../components/SubmissionSheet'
import { useCollection } from '../lib/useCollection'
import type { NewsItem } from '../types'

type NewsSection = 'activity' | 'community'

const sections: Array<{ key: NewsSection; label: string; emptyTitle: string }> = [
  { key: 'activity', label: '官方动态', emptyTitle: '还没有官方动态' },
  { key: 'community', label: '社区动态', emptyTitle: '还没有社区动态' },
]

function shortDate(value: string): string {
  return value.slice(5, 10).replace('-', '.')
}

export function NewsPage() {
  const [section, setSection] = useState<NewsSection>('activity')
  const [characterFilter, setCharacterFilter] = useState('all')
  const { status, items } = useCollection<NewsItem>(`/api/v1/news?section=${section}`)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const activeSection = sections.find((item) => item.key === section) ?? sections[0]
  const filteredItems = items.filter(
    (item) => characterFilter === 'all' || (item.character_tag || '综合') === characterFilter,
  )

  return (
    <section className="page news-page">
      <PageHeader eyebrow="TRANSMISSIONS" title="资讯" />

      <div className="segmented" role="tablist" aria-label="资讯分类">
        {sections.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={section === item.key}
            className={section === item.key ? 'is-active' : ''}
            onClick={() => {
              setSection(item.key)
              setNotice('')
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="page-filter-row">
        <CharacterFilter value={characterFilter} onChange={setCharacterFilter} />
      </div>

      {section === 'community' && (
        <section className="news-cta">
          <div>
            <p className="page-eyebrow">COMMUNITY POSTS</p>
            <h2>分享你的观测日常</h2>
          </div>
          <button type="button" className="primary-button news-cta-button" onClick={() => setSubmitOpen(true)}>
            投稿社区动态
          </button>
        </section>
      )}
      {notice && (
        <p className="form-success news-notice" role="status">
          {notice}
        </p>
      )}

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="news" title="暂时无法读取" />}

      {status === 'ready' && filteredItems.length === 0 && (
        <EmptyState icon="news" title={activeSection.emptyTitle} />
      )}

      {status === 'ready' && filteredItems.length > 0 && (
        <div className="simple-list news-list">
          {filteredItems.map((item) => (
            <a className="simple-card news-card" href={`#news/${encodeURIComponent(item.id)}`} key={item.id}>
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
