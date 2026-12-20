import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { EventItem } from '../types'

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; item: EventItem }
  | { status: 'not_found' }
  | { status: 'error' }

export function EventDetailPage({ eventId }: { eventId: string }) {
  const [state, setState] = useState<DetailState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; item: EventItem }>(`/api/v1/events/${encodeURIComponent(eventId)}`)
      .then((payload) => {
        if (!cancelled) setState({ status: 'ready', item: payload.item })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: 'not_found' })
          return
        }
        setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [eventId])

  const goBack = () => {
    if (window.history.length > 1) {
      window.history.back()
    } else {
      window.location.hash = '#map'
    }
  }

  return (
    <section className="page event-detail-page">
      <button type="button" className="detail-back" onClick={goBack}>
        <Icon name="back" size={18} />
        返回
      </button>

      {state.status === 'loading' && <p className="loading-line">正在读取…</p>}

      {state.status === 'not_found' && <EmptyState icon="calendar" title="活动不存在" />}

      {state.status === 'error' && <EmptyState icon="calendar" title="暂时无法读取" />}

      {state.status === 'ready' && (
        <article className="event-detail">
          <p className="page-eyebrow">EVENT</p>
          <h1>{state.item.title}</h1>

          <div className="detail-chips">
            <span className="chip">{state.item.category === 'official' ? '官方' : '同人'}</span>
            <span className="chip">{state.item.mode === 'online' ? '线上' : '线下'}</span>
          </div>

          <dl className="detail-meta">
            <div>
              <dt>日期</dt>
              <dd>{state.item.event_date}</dd>
            </div>
            {(state.item.start_time || state.item.end_time) && (
              <div>
                <dt>时间</dt>
                <dd>
                  {state.item.start_time || '—'}
                  {state.item.end_time ? ` – ${state.item.end_time}` : ''}
                </dd>
              </div>
            )}
            <div>
              <dt>地点</dt>
              <dd>
                {state.item.mode === 'online'
                  ? '线上'
                  : [state.item.city, state.item.venue].filter(Boolean).join(' · ') || '—'}
              </dd>
            </div>
            {state.item.host && (
              <div>
                <dt>主办方</dt>
                <dd>{state.item.host}</dd>
              </div>
            )}
          </dl>

          {state.item.description && <p className="event-description">{state.item.description}</p>}
        </article>
      )}
    </section>
  )
}
