import { Icon } from '../components/Icon'
import { onlineDateLabel, onlineEvents, onlineWeekday } from '../data/onlineEvents'

export function OnlineStationPage() {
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
        <span>{onlineEvents.length} 场线上活动</span>
      </div>

      <div className="online-station-list">
        {onlineEvents.map((event) => (
          <article className="online-event-card" key={event.id}>
            <div className="online-event-date">
              <strong>{onlineDateLabel(event.date)}</strong>
              <span>{onlineWeekday(event.date)}</span>
            </div>
            <div className="online-event-main">
              <div className="event-tags">
                <span className="tag tag--official">官方</span>
                <span className="tag tag--online">线上</span>
                <span className="tag tag--today">{event.status}</span>
              </div>
              <h3>{event.title}</h3>
              <p>
                <Icon name="clock" size={13} />
                {event.startTime}–{event.endTime}
                <Icon name="signal" size={13} />
                {event.venue}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
