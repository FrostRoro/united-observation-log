import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { HallItem } from '../types'

export function HallPage() {
  const { status, items } = useCollection<HallItem>('/api/v1/hall')

  return (
    <section className="page">
      <PageHeader eyebrow="HALL OF MOMENTS" title="神人榜" />

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="spark" title="暂时无法读取" />}

      {status === 'ready' && items.length === 0 && <EmptyState icon="spark" title="神人榜还是空的" />}

      {status === 'ready' && items.length > 0 && (
        <div className="simple-list">
          {items.map((item) => (
            <article className="simple-card" key={item.id}>
              <div>
                <h2>{item.title}</h2>
                <p>
                  {item.eventTitle} · {item.tag}
                </p>
              </div>
              <span className="chip">{item.score.toFixed(1)}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
