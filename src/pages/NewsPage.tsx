import { useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { NewsItem } from '../types'

type NewsSection = 'activity' | 'community'

const sections: Array<{ key: NewsSection; label: string; emptyTitle: string }> = [
  { key: 'activity', label: '活动动态', emptyTitle: '还没有活动动态' },
  { key: 'community', label: '社区动态', emptyTitle: '还没有社区动态' },
]

export function NewsPage() {
  const [section, setSection] = useState<NewsSection>('activity')
  const { status, items } = useCollection<NewsItem>(`/api/v1/news?section=${section}`)
  const activeSection = sections.find((item) => item.key === section) ?? sections[0]

  return (
    <section className="page">
      <PageHeader eyebrow="TRANSMISSIONS" title="资讯" />

      <div className="segmented" role="tablist" aria-label="资讯分类">
        {sections.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={section === item.key}
            className={section === item.key ? 'is-active' : ''}
            onClick={() => setSection(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="news" title="暂时无法读取" />}

      {status === 'ready' && items.length === 0 && (
        <EmptyState icon="news" title={activeSection.emptyTitle} />
      )}

      {status === 'ready' && items.length > 0 && (
        <div className="simple-list">
          {items.map((item) => (
            <article className="simple-card" key={item.id}>
              <div>
                <h2>{item.title}</h2>
                <p>{item.source || '联合观测日志'}</p>
              </div>
              <span className="chip">{item.category}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
