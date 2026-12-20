import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { HallItem } from '../types'

export function HallPage() {
  const { status, items } = useCollection<HallItem>('/api/v1/hall')

  return (
    <section className="page">
      <PageHeader
        eyebrow="HALL OF MOMENTS"
        title="神人榜"
        subtitle="只记录事件，不审判人。"
      />

      {status === 'loading' && <p className="loading-line">正在读取神人榜…</p>}

      {status === 'error' && (
        <EmptyState
          icon="spark"
          title="神人榜暂时无法读取"
          description="数据服务没有响应，请稍后再试。"
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <EmptyState
          icon="spark"
          title="神人榜还是空的"
          description="这里记录的是事件，不是对人的审判。第一则观测记录会出现在这里。"
          hint="投稿通道将在登录功能接入后开放"
        />
      )}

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
