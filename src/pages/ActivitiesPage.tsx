import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { EventItem } from '../types'

export function ActivitiesPage() {
  const { status, items } = useCollection<EventItem>('/api/v1/events')

  return (
    <section className="page">
      <PageHeader
        eyebrow="ACTIVITIES"
        title="活动"
        subtitle="线下与线上的观测活动会记录在这里。"
      />

      {status === 'loading' && <p className="loading-line">正在读取活动…</p>}

      {status === 'error' && (
        <EmptyState
          icon="calendar"
          title="活动暂时无法读取"
          description="数据服务没有响应，请稍后再试。"
        />
      )}

      {status === 'ready' && items.length === 0 && (
        <EmptyState
          icon="calendar"
          title="还没有活动"
          description="第一批活动录入后，会在这里出现时间、地点与参与方式。"
          hint="当前为空白上线阶段"
        />
      )}

      {status === 'ready' && items.length > 0 && (
        <div className="simple-list">
          {items.map((event) => (
            <article className="simple-card" key={event.id}>
              <div>
                <h2>{event.title}</h2>
                <p>
                  {event.event_date}
                  {event.city ? ` · ${event.city}` : ''}
                  {event.mode === 'online' ? ' · 线上' : ''}
                </p>
              </div>
              <span className="chip">{event.category === 'official' ? '官方' : '同人'}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
