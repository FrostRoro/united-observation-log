import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { onlineDateLabel, onlineWeekday } from '../data/onlineEvents'
import { useCollection } from '../lib/useCollection'
import type { EventItem } from '../types'

function onlineStatus(event: EventItem): string {
  const today = new Date().toISOString().slice(0, 10)
  if (event.event_date > today) return '即将开始'
  if (event.event_date === today) return '今天'
  return '已结束'
}

export function OnlineStationPage() {
  const { status, items } = useCollection<EventItem>('/api/v1/events')
  const online = items
    .filter((event) => event.mode === 'online')
    .sort(
      (a, b) =>
        b.event_date.localeCompare(a.event_date) ||
        (b.start_time || '').localeCompare(a.start_time || ''),
    )

  const goBack = () => {
    if (window.history.length > 1) window.history.back()
    else window.location.hash = '#map'
  }

  return (
    <section className="page online-station-page">
      <button type="button" className="detail-back" onClick={goBack}>
        <Icon name="back" size={18} />
        返回
      </button>

      <div className="section-heading">
        <h2>线上观测</h2>
        <span>{online.length} 场线上活动</span>
      </div>

      {status === 'loading' && <p className="loading-line">正在读取…</p>}
      {status === 'error' && <EmptyState icon="signal" title="暂时无法读取" />}
      {status === 'ready' && online.length === 0 && (
        <EmptyState icon="signal" title="还没有线上活动" />
      )}

      {status === 'ready' && online.length > 0 && (
        <div className="online-station-list">
          {online.map((event) => (
            <a className="online-event-card" href={`#event/${encodeURIComponent(event.id)}`} key={event.id}>
              <div className="online-event-date">
                <strong>{onlineDateLabel(event.event_date)}</strong>
                <span>{onlineWeekday(event.event_date)}</span>
              </div>
              <div className="online-event-main">
                <div className="event-tags">
                  <span className="tag tag--official">官方</span>
                  <span className="tag tag--online">线上</span>
                  <span className="tag tag--character">{event.character_tag || '综合'}</span>
                  <span className="tag tag--today">{onlineStatus(event)}</span>
                </div>
                <h3>{event.title}</h3>
                <p>
                  <Icon name="clock" size={13} />
                  {event.start_time}–{event.end_time}
                  <Icon name="signal" size={13} />
                  {event.venue}
                </p>
              </div>
              <Icon name="chevron" size={18} />
            </a>
          ))}
        </div>
      )}
    </section>
  )
}
