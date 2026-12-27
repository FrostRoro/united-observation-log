import { useState, type ReactNode } from 'react'
import { CharacterFilter } from '../components/CharacterPicker'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { EventSubmitSheet } from '../components/SubmissionSheet'
import { useCollection } from '../lib/useCollection'
import type { EventItem } from '../types'

type FilterKey = 'all' | 'official' | 'fan' | 'online' | 'offline'
type ActivityView = 'calendar' | 'timeline'
type ActivityEvent = EventItem

const filters: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'official', label: '官方' },
  { key: 'fan', label: '同人' },
  { key: 'online', label: '线上' },
  { key: 'offline', label: '线下' },
]

const pad2 = (value: number) => String(value).padStart(2, '0')
const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function weekdayShort(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return weekdayNames[new Date(year, month - 1, day).getDay()]
}

function matchesFilter(event: EventItem, filter: FilterKey): boolean {
  if (filter === 'all') return true
  if (filter === 'official' || filter === 'fan') return event.category === filter
  return event.mode === filter
}

function sortByDateAsc(a: EventItem, b: EventItem): number {
  return (
    a.event_date.localeCompare(b.event_date) ||
    (a.start_time || '').localeCompare(b.start_time || '')
  )
}

function EventCard({
  event,
  variant,
  today,
}: {
  event: ActivityEvent
  variant: ActivityView
  today: string
}) {
  const day = Number(event.event_date.slice(8, 10))
  const venue =
    event.mode === 'online'
      ? '线上'
      : [event.city, event.venue].filter(Boolean).join(' · ') || '—'
  const timeRange =
    event.start_time || event.end_time
      ? `${event.start_time || '—'}${event.end_time ? `–${event.end_time}` : ''}`
      : ''

  return (
    <a
      className={`event-card event-card--${variant}`}
      href={`#event/${encodeURIComponent(event.id)}`}
    >
      {event.cover_url && <img className="event-cover" src={event.cover_url} alt="" />}
      <span className="event-side">
        <span className="event-side-big">
          {variant === 'timeline' ? pad2(day) : event.start_time || '--:--'}
        </span>
        <span className="event-side-small">
          {variant === 'timeline' ? weekdayShort(event.event_date) : event.timezone || 'CST'}
        </span>
      </span>

      <span className="event-main">
        <span className="event-tags">
          <span className={`tag tag--${event.category}`}>
            {event.category === 'official' ? '官方' : '同人'}
          </span>
          <span className={`tag tag--${event.mode}`}>
            {event.mode === 'online' ? '线上' : '线下'}
          </span>
          <span className="tag tag--character">{event.character_tag || '综合'}</span>
          {event.event_date === today && <span className="tag tag--today">今天</span>}
        </span>
        <span className="event-title">{event.title}</span>
        <span className="event-meta">
          {variant === 'timeline' && timeRange && <span>{timeRange}</span>}
          <span>{venue}</span>
        </span>
      </span>

      <span className="event-arrow">
        <Icon name="chevron" size={18} />
      </span>
    </a>
  )
}

export function ActivitiesPage() {
  const { status, items } = useCollection<EventItem>('/api/v1/events')
  const [todayDate] = useState(() => new Date())
  const today = `${todayDate.getFullYear()}-${pad2(todayDate.getMonth() + 1)}-${pad2(todayDate.getDate())}`

  const [filter, setFilter] = useState<FilterKey>('all')
  const [characterFilter, setCharacterFilter] = useState('all')
  const [view, setView] = useState<ActivityView>('calendar')
  const [submitOpen, setSubmitOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [calendar, setCalendar] = useState(() => ({
    year: todayDate.getFullYear(),
    month: todayDate.getMonth(),
    selectedDate: today,
  }))

  const allEvents: ActivityEvent[] = items
  const characterMatched = allEvents.filter(
    (event) =>
      characterFilter === 'all' || (event.character_tag || '综合') === characterFilter,
  )
  const filtered = characterMatched.filter((event) => matchesFilter(event, filter))
  const monthKey = `${calendar.year}-${pad2(calendar.month + 1)}`
  const monthEvents = filtered
    .filter((event) => event.event_date.slice(0, 7) === monthKey)
    .sort(sortByDateAsc)
  const selectedEvents = filtered
    .filter((event) => event.event_date === calendar.selectedDate)
    .sort(sortByDateAsc)

  const daysInMonth = new Date(calendar.year, calendar.month + 1, 0).getDate()
  const firstWeekday = (new Date(calendar.year, calendar.month, 1).getDay() + 6) % 7

  const cells: ReactNode[] = []
  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push(<span className="cal-day is-blank" key={`blank-start-${i}`} aria-hidden="true" />)
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${calendar.year}-${pad2(calendar.month + 1)}-${pad2(day)}`
    const dayEvents = monthEvents.filter((event) => event.event_date === date)
    const classes = ['cal-day']
    if (dayEvents.length > 0) classes.push('has-event')
    if (date === today) classes.push('is-today')
    if (date === calendar.selectedDate) classes.push('is-selected')
    cells.push(
      <button
        className={classes.join(' ')}
        key={date}
        type="button"
        aria-pressed={date === calendar.selectedDate}
        aria-label={`${calendar.month + 1}月${day}日${dayEvents.length > 0 ? `，${dayEvents.length} 场活动` : ''}`}
        title={
          dayEvents.length > 0
            ? dayEvents
                .map((event) => `${event.title}${event.city || event.venue ? ` · ${[event.city, event.venue].filter(Boolean).join(' ')}` : ''}`)
                .join('\n')
            : undefined
        }
        onClick={() => setCalendar((current) => ({ ...current, selectedDate: date }))}
      >
        <span className="cal-num">{day}</span>
        <span className="cal-dots">
          {dayEvents.slice(0, 3).map((event) => (
            <span className={`cal-dot cat-${event.category}`} key={event.id} />
          ))}
        </span>
      </button>,
    )
  }
  const remainder = (7 - (cells.length % 7)) % 7
  for (let i = 0; i < remainder; i += 1) {
    cells.push(<span className="cal-day is-blank" key={`blank-end-${i}`} aria-hidden="true" />)
  }

  const changeMonth = (delta: number) => {
    const next = new Date(calendar.year, calendar.month + delta, 1)
    const year = next.getFullYear()
    const month = next.getMonth()
    const nextMonthEvents = filtered
      .filter((event) => event.event_date.slice(0, 7) === `${year}-${pad2(month + 1)}`)
      .sort(sortByDateAsc)
    const todayKey = `${year}-${pad2(month + 1)}-${pad2(todayDate.getDate())}`
    const selectedDate =
      year === todayDate.getFullYear() && month === todayDate.getMonth()
        ? nextMonthEvents.some((event) => event.event_date === today)
          ? today
          : nextMonthEvents[0]?.event_date ?? todayKey
        : nextMonthEvents[0]?.event_date ?? `${year}-${pad2(month + 1)}-01`
    setCalendar({ year, month, selectedDate })
  }

  const timelineEvents = filtered
    .slice()
    .sort((a, b) => b.event_date.localeCompare(a.event_date) || (b.start_time || '').localeCompare(a.start_time || ''))

  const timelineGroups: Array<{ key: string; label: string; items: EventItem[] }> = []
  for (const event of timelineEvents) {
    const key = event.event_date.slice(0, 7)
    const last = timelineGroups[timelineGroups.length - 1]
    if (last && last.key === key) {
      last.items.push(event)
    } else {
      const [year, month] = event.event_date.split('-').map(Number)
      timelineGroups.push({ key, label: `${year}年${month}月`, items: [event] })
    }
  }

  const dayHeading = `${Number(calendar.selectedDate.slice(5, 7))}月${Number(calendar.selectedDate.slice(8, 10))}日 · ${weekdayShort(calendar.selectedDate)}`

  return (
    <section className="page activities-page">
      <div className="activities-head">
        <PageHeader eyebrow="OBSERVATION CALENDAR" title="活动" />
        <div className="activities-head-actions">
          <a className="activities-map-link" href="#map">
            <Icon name="map" size={13} />
            查看地图
          </a>
          <div
            className="segmented activity-segment activity-segment--compact"
            role="tablist"
            aria-label="活动展示方式"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === 'calendar'}
              className={view === 'calendar' ? 'is-active' : ''}
              onClick={() => setView('calendar')}
            >
              <Icon name="calendar" size={13} />
              日历
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'timeline'}
              className={view === 'timeline' ? 'is-active' : ''}
              onClick={() => setView('timeline')}
            >
              <Icon name="list" size={13} />
              时间轴
            </button>
          </div>
          <button
            type="button"
            className="primary-button activities-publish"
            onClick={() => setSubmitOpen(true)}
          >
            发布活动
          </button>
        </div>
      </div>
      {notice && <p className="form-success">{notice}</p>}

      <div className="filter-chips" role="tablist" aria-label="活动筛选">
        {filters.map((item) => {
          const count = characterMatched.filter((event) => matchesFilter(event, item.key)).length
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              className={`filter-chip${filter === item.key ? ' is-active' : ''}`}
              onClick={() => setFilter(item.key)}
            >
              <span className={`filter-dot filter-dot--${item.key}`} />
              {item.label}
              <span className="filter-count">{count}</span>
            </button>
          )
        })}
      </div>

      <div className="page-filter-row">
        <CharacterFilter value={characterFilter} onChange={setCharacterFilter} />
      </div>

      {status === 'loading' && <p className="loading-line">正在读取…</p>}

      {status === 'error' && <EmptyState icon="calendar" title="暂时无法读取" />}

      {status === 'ready' && allEvents.length === 0 && <EmptyState icon="calendar" title="还没有活动" />}

      {status === 'ready' && allEvents.length > 0 && filtered.length === 0 && (
        <EmptyState icon="calendar" title="这个筛选下还没有活动" />
      )}

      {status === 'ready' && filtered.length > 0 && view === 'calendar' && (
        <div className="calendar-layout">
          <section className="calendar-card" aria-label="活动日历">
            <div className="cal-head">
              <div className="cal-title">
                <b>
                  {calendar.year}年{calendar.month + 1}月
                </b>
                <span>{monthEvents.length} 场</span>
              </div>
              <div className="cal-head-right">
                <button type="button" className="cal-arrow" onClick={() => changeMonth(-1)} aria-label="上个月">
                  <Icon name="back" size={16} />
                </button>
                <button type="button" className="cal-arrow" onClick={() => changeMonth(1)} aria-label="下个月">
                  <Icon name="chevron" size={16} />
                </button>
              </div>
            </div>
            <div className="cal-weekdays">
              {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="cal-grid">{cells}</div>
            {monthEvents.length > 0 && (
              <div className="calendar-month-agenda">
                <div className="calendar-month-agenda-head">
                  <span>本月活动</span>
                  <span>{monthEvents.length} 场</span>
                </div>
                <div className="calendar-agenda-list">
                  {monthEvents.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      className={`calendar-agenda-item${event.event_date === calendar.selectedDate ? ' is-selected' : ''}`}
                      onClick={() =>
                        setCalendar((current) => ({ ...current, selectedDate: event.event_date }))
                      }
                    >
                      <span className="calendar-agenda-date">
                        <b>{event.event_date.slice(8, 10)}</b>
                        <small>{weekdayShort(event.event_date)}</small>
                      </span>
                      <span className="calendar-agenda-main">
                        <strong>{event.title}</strong>
                        <small>
                          {event.mode === 'online'
                            ? '线上'
                            : [event.city, event.venue].filter(Boolean).join(' · ') || '地点待定'}
                        </small>
                      </span>
                      <Icon name="chevron" size={14} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="day-section" aria-label="当日活动">
            <div className="day-heading">
              <h2>{dayHeading}</h2>
              <span>{selectedEvents.length} 场活动</span>
            </div>
            {selectedEvents.length === 0 ? (
              <div className="day-empty">
                <strong>这一天没有观测安排</strong>
                <button type="button" className="secondary-button" onClick={() => setView('timeline')}>
                  切换到时间轴
                </button>
              </div>
            ) : (
              <div className="event-list">
                {selectedEvents.map((event) => (
                  <EventCard key={event.id} event={event} variant="calendar" today={today} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {status === 'ready' && filtered.length > 0 && view === 'timeline' && (
        <div className="timeline-view">
          <div className="timeline-summary">
            <span>共 {timelineEvents.length} 场观测事件</span>
            <span>由新及旧</span>
          </div>
          {timelineEvents.length === 0 ? (
            <EmptyState icon="calendar" title="这个分类下还没有活动" />
          ) : (
            <div className="timeline">
              {timelineGroups.map((group) => (
                <section className="timeline-group" key={group.key}>
                  <header className="timeline-month">
                    <span>{group.label}</span>
                    <i />
                    <span className="count">{group.items.length} 场</span>
                  </header>
                  <div className="timeline-list">
                    {group.items.map((event) => (
                      <EventCard key={event.id} event={event} variant="timeline" today={today} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {submitOpen && (
        <EventSubmitSheet
          onClose={() => setSubmitOpen(false)}
          onSubmitted={(message) => {
            setSubmitOpen(false)
            setNotice(message)
          }}
        />
      )}
    </section>
  )
}
