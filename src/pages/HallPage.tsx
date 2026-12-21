import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { HallItem } from '../types'

const pad2 = (value: number) => String(value).padStart(2, '0')

export function HallPage() {
  const { status, items } = useCollection<HallItem>('/api/v1/hall')

  return (
    <section className="page hall-page">
      <PageHeader eyebrow="HALL OF MOMENTS" title="神人榜" />

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="spark" title="暂时无法读取" />}

      {status === 'ready' && items.length === 0 && <EmptyState icon="spark" title="神人榜还是空的" />}

      {status === 'ready' && items.length > 0 && (
        <div className="hall-list">
          {items.map((item, index) => (
            <a className="hall-card" href={`#moment/${encodeURIComponent(item.id)}`} key={item.id}>
              <span className="hall-rank">{pad2(index + 1)}</span>
              <span className="hall-main">
                <span className="event-tags">
                  <span className="tag tag--fan">{item.tag}</span>
                </span>
                <span className="hall-title">{item.title}</span>
                <span className="hall-meta">
                  {item.eventTitle} · {item.eventDate}
                </span>
              </span>
              <span className="hall-score">
                <small>神人指数</small>
                <b>{item.score.toFixed(1)}</b>
              </span>
            </a>
          ))}
        </div>
      )}
    </section>
  )
}
