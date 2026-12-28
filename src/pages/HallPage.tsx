import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { EmojiBar, type EmojiBarUpdate } from '../components/EmojiBar'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { MomentSubmitSheet } from '../components/SubmissionSheet'
import { apiRequest } from '../lib/api'
import type { EventItem, HallItem } from '../types'

const pad2 = (value: number) => String(value).padStart(2, '0')

interface HallState {
  status: 'loading' | 'ready' | 'error'
  items: HallItem[]
  emojiOptions: string[]
}

export function HallPage() {
  const [state, setState] = useState<HallState>({
    status: 'loading',
    items: [],
    emojiOptions: [],
  })
  const [submitOpen, setSubmitOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [events, setEvents] = useState<EventItem[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [filterOpen, setFilterOpen] = useState(false)
  const [filterEvent, setFilterEvent] = useState<EventItem | null>(null)
  const [filterYear, setFilterYear] = useState(() => new Date().getFullYear())
  const [filterMonth, setFilterMonth] = useState(() => new Date().getMonth() + 1)

  useEffect(() => {
    let cancelled = false
    apiRequest<{
      ok: boolean
      items: HallItem[]
      emojiOptions?: string[]
    }>('/api/v1/hall')
      .then((payload) => {
        if (cancelled) return
        setState({
          status: 'ready',
          items: payload.items ?? [],
          emojiOptions: payload.emojiOptions ?? [],
        })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', items: [], emojiOptions: [] })
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; items: EventItem[] }>('/api/v1/events')
      .then((payload) => {
        if (!cancelled) setEvents(payload.items ?? [])
      })
      .catch(() => {
        if (!cancelled) setEvents([])
      })
      .finally(() => {
        if (!cancelled) setEventsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const openEventFilter = () => {
    if (filterEvent) {
      setFilterYear(Number(filterEvent.event_date.slice(0, 4)))
      setFilterMonth(Number(filterEvent.event_date.slice(5, 7)))
    }
    setFilterOpen(true)
  }

  const updateEmojis = (entryId: string, update: EmojiBarUpdate) => {
    setState((current) => {
      if (current.status !== 'ready') return current
      const items = current.items
        .map((item) =>
          item.id === entryId
            ? {
                ...item,
                emojiCounts: update.emojiCounts,
                topEmojis: update.topEmojis,
                myEmojis: update.myEmojis,
                reactionCount: update.reactionCount,
                score: update.score,
              }
            : item,
        )
        .sort((a, b) => b.score - a.score)
      return { ...current, items }
    })
  }

  if (filterOpen) {
    const years = Array.from(
      new Set([String(filterYear), ...events.map((event) => event.event_date.slice(0, 4))]),
    ).sort((a, b) => b.localeCompare(a))
    const monthKey = `${filterYear}-${pad2(filterMonth)}`
    const monthEvents = events
      .filter((event) => event.event_date.slice(0, 7) === monthKey)
      .sort(
        (a, b) =>
          a.event_date.localeCompare(b.event_date) ||
          (a.start_time || '').localeCompare(b.start_time || ''),
      )

    return (
      <section className="page hall-page">
        <button type="button" className="detail-back" onClick={() => setFilterOpen(false)}>
          <Icon name="back" size={18} />
          返回神人榜
        </button>
        <PageHeader eyebrow="FILTER BY EVENT" title="按活动筛选" />

        <div className="hall-filter-controls">
          <label className="field">
            <span>年份</span>
            <select value={filterYear} onChange={(event) => setFilterYear(Number(event.target.value))}>
              {years.map((year) => (
                <option value={Number(year)} key={year}>
                  {year} 年
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>月份</span>
            <select value={filterMonth} onChange={(event) => setFilterMonth(Number(event.target.value))}>
              {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
                <option value={month} key={month}>
                  {month} 月
                </option>
              ))}
            </select>
          </label>
        </div>

        {eventsLoading && <p className="loading-line">正在读取活动…</p>}
        {!eventsLoading && monthEvents.length === 0 && (
          <EmptyState icon="calendar" title="这个月没有可筛选的活动" />
        )}
        {!eventsLoading && monthEvents.length > 0 && (
          <div className="hall-filter-events">
            {monthEvents.map((event) => (
              <button
                type="button"
                className="hall-filter-event"
                key={event.id}
                onClick={() => {
                  setFilterEvent(event)
                  setFilterOpen(false)
                  window.scrollTo({ top: 0 })
                }}
              >
                <span className="hall-filter-date">
                  <strong>{`${event.event_date.slice(5, 7)}.${event.event_date.slice(8, 10)}`}</strong>
                  <small>{event.mode === 'online' ? '线上' : event.city || '线下'}</small>
                </span>
                <span className="hall-filter-copy">
                  <strong>{event.title}</strong>
                  <small>
                    {event.category === 'official' ? '官方' : '同人'} ·{' '}
                    {event.mode === 'online' ? '线上' : '线下'}
                  </small>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            ))}
          </div>
        )}
      </section>
    )
  }

  const visibleItems = filterEvent
    ? state.items.filter((item) => item.eventId === filterEvent.id)
    : state.items

  return (
    <section className="page hall-page">
      <PageHeader eyebrow="HALL OF DEITY EVENTS" title="神人榜" />

      <section className="hall-cta">
        <div>
          <p className="page-eyebrow">SUBMIT A DEITY EVENT</p>
          <h2>发现了一个值得记下的神人事件？</h2>
        </div>
        <button type="button" className="primary-button hall-cta-button" onClick={() => setSubmitOpen(true)}>
          投稿事件
        </button>
      </section>
      {notice && (
        <p className="form-success hall-notice" role="status">
          {notice}
        </p>
      )}

      <div className="hall-filter-bar">
        <button type="button" className="secondary-button hall-filter-open" onClick={openEventFilter}>
          <Icon name="calendar" size={14} />
          {filterEvent ? '更换筛选活动' : '按活动筛选'}
        </button>
        {filterEvent && (
          <span className="hall-active-filter">
            当前活动：{filterEvent.title}
            <button type="button" onClick={() => setFilterEvent(null)}>
              清除
            </button>
          </span>
        )}
      </div>

      {state.status === 'loading' && <p className="loading-line">正在读取…</p>}

      {state.status === 'error' && <EmptyState icon="spark" title="暂时无法读取" />}

      {state.status === 'ready' && state.items.length === 0 && (
        <EmptyState icon="spark" title="神人榜还是空的" />
      )}

      {state.status === 'ready' && state.items.length > 0 && visibleItems.length === 0 && (
        <EmptyState icon="spark" title="这个活动下还没有神人事件" />
      )}

      {state.status === 'ready' && visibleItems.length > 0 && (
        <div className="hall-list">
          {visibleItems.map((item) => {
            const protagonist = item.protagonist?.trim() || '未定义观测者'
            const protagonistLabel =
              (item.protagonistCount ?? 0) > 1
                ? `${protagonist}等${item.protagonistCount}人`
                : protagonist
            return (
            <article className={`hall-card${item.imageUrl ? ' hall-card--with-image' : ''}`} key={item.id}>
              <a
                className="hall-card-main"
                href={`#moment/${encodeURIComponent(item.id)}`}
                aria-label={`查看 ${item.title}`}
              >
                {item.imageUrl && (
                  <span className="hall-card-visual" aria-hidden="true">
                    <img src={item.imageUrl} alt="" loading="lazy" />
                  </span>
                )}
                <span className="hall-score hall-score--left">
                  <small>神人指数</small>
                  <b>{item.score.toFixed(1)}</b>
                </span>
                <span className="hall-main">
                  <span className="hall-protagonist">{protagonistLabel}</span>
                  <span className="hall-event-title">{item.title}</span>
                  <span className="hall-meta">
                    {typeof item.ratingCount === 'number' && `${item.ratingCount} 人评分`}
                    {typeof item.ratingCount === 'number' && typeof item.commentCount === 'number' && ' · '}
                    {typeof item.commentCount === 'number' && `${item.commentCount} 条评论`}
                    {' · '}
                    {item.eventDate.replaceAll('-', '.')}
                  </span>
                </span>
              </a>
              {state.emojiOptions.length > 0 && (
                <EmojiBar
                  entryId={item.id}
                  topEmojis={item.topEmojis ?? []}
                  emojiCounts={item.emojiCounts ?? {}}
                  myEmojis={item.myEmojis ?? []}
                  emojiOptions={state.emojiOptions}
                  onUpdate={(update) => updateEmojis(item.id, update)}
                />
              )}
            </article>
            )
          })}
        </div>
      )}

      {submitOpen && (
        <MomentSubmitSheet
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
