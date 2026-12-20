import { useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { NewsItem } from '../types'

type NewsSection = 'activity' | 'community'

const sections: Array<{ key: NewsSection; label: string; emptyTitle: string; emptyText: string }> = [
  {
    key: 'activity',
    label: '活动动态',
    emptyTitle: '还没有活动动态',
    emptyText: '官方公告、活动预告与现场记录会出现在这里。',
  },
  {
    key: 'community',
    label: '社区动态',
    emptyTitle: '还没有社区动态',
    emptyText: '来自观测者的新闻线索与社区投稿会出现在这里。',
  },
]

export function NewsPage() {
  const [section, setSection] = useState<NewsSection>('activity')
  const { status, items } = useCollection<NewsItem>(`/api/v1/news?section=${section}`)
  const activeSection = sections.find((item) => item.key === section) ?? sections[0]

  return (
    <section className="page">
      <PageHeader
        eyebrow="TRANSMISSIONS"
        title="资讯"
        subtitle="活动动态与社区动态，分别接收来自官方和观测者的信号。"
      />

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

      {status === 'loading' && <p className="loading-line">正在读取资讯…</p>}

      {status === 'error' && (
        <EmptyState
          icon="news"
          title="资讯暂时无法读取"
          description="数据服务没有响应，请稍后再试。"
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <EmptyState
          icon="news"
          title={activeSection.emptyTitle}
          description={activeSection.emptyText}
          hint="当前没有已发布的内容"
        />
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
