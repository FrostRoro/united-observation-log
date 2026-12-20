import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { useCollection } from '../lib/useCollection'
import type { EventItem } from '../types'

export function ActivitiesPage() {
  const { status, items } = useCollection<EventItem>('/api/v1/events')

  return (
    <section className="page">
      <PageHeader eyebrow="ACTIVITIES" title="活动" />

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="calendar" title="暂时无法读取" />}

      {status === 'ready' && items.length === 0 && <EmptyState icon="calendar" title="还没有活动" />}

      {status === 'ready' && items.length > 0 && (
        <div className="simple-list">
          {items.map((event) => (
            <a className="simple-card" href={`#event/${encodeURIComponent(event.id)}`} key={event.id}>
              <div>
                <h2>{event.title}</h2>
                <p>
                  {event.event_date}
                  {event.city ? ` · ${event.city}` : ''}
                  {event.mode === 'online' ? ' · 线上' : ''}
                </p>
              </div>
              <span className="chip">{event.category === 'official' ? '官方' : '同人'}</span>
            </a>
          ))}
        </div>
      )}
    </section>
  )
}
