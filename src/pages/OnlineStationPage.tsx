import { Icon } from '../components/Icon'

interface OnlineEvent {
  id: string
  date: string
  weekday: string
  title: string
  time: string
  venue: string
  status: string
}

const onlineEvents: OnlineEvent[] = [
  {
    id: 'online-vwp',
    date: '12.24',
    weekday: '周四',
    title: 'V.W.P 新企划特别放送',
    time: '20:00–22:00',
    venue: '线上观测站 · 特别放送',
    status: '即将开始',
  },
  {
    id: 'online-kafu',
    date: '12.20',
    weekday: '周日',
    title: '花譜 线上直播同步观测',
    time: '19:00–21:30',
    venue: '线上观测站 · 直播间',
    status: '已结束',
  },
  {
    id: 'online-fes',
    date: '10.04',
    weekday: '周日',
    title: '神椿音乐节 · 线上同步观测',
    time: '18:00–22:00',
    venue: '线上观测站 · 主舞台',
    status: '已结束',
  },
]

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
        <h2>线上观测站</h2>
        <span>{onlineEvents.length} 场线上活动</span>
      </div>

      <div className="online-station-list">
        {onlineEvents.map((event) => (
          <article className="online-event-card" key={event.id}>
            <div className="online-event-date">
              <strong>{event.date}</strong>
              <span>{event.weekday}</span>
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
                {event.time}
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
