import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { MomentDetail } from '../types'

type MomentState =
  | { status: 'loading' }
  | { status: 'ready'; item: MomentDetail }
  | { status: 'not_found' }
  | { status: 'error' }

export function MomentDetailPage({ momentId }: { momentId: string }) {
  const [state, setState] = useState<MomentState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; item: MomentDetail }>(`/api/v1/hall/${encodeURIComponent(momentId)}`)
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
  }, [momentId])

  const goBack = () => {
    if (window.history.length > 1) {
      window.history.back()
    } else {
      window.location.hash = '#hall'
    }
  }

  return (
    <section className="page moment-detail-page">
      <button type="button" className="detail-back" onClick={goBack}>
        <Icon name="back" size={18} />
        返回
      </button>

      {state.status === 'loading' && <p className="loading-line">正在读取…</p>}
      {state.status === 'not_found' && <EmptyState icon="spark" title="记录不存在" />}
      {state.status === 'error' && <EmptyState icon="spark" title="暂时无法读取" />}

      {state.status === 'ready' && (
        <>
          <article className="moment-hero">
            <p className="page-eyebrow">MOMENT FILE</p>
            <div className="detail-chips">
              <span className="chip">{state.item.tag}</span>
              <span className="chip">{state.item.eventDate}</span>
            </div>
            <h1>{state.item.title}</h1>
            <div className="moment-score">
              <span>神人指数</span>
              <strong>{state.item.score.toFixed(1)}</strong>
            </div>
          </article>

          {state.item.protagonist && (
            <section className="moment-section">
              <h2>事件主人公</h2>
              <div className="moment-protagonist">
                <div className="profile-avatar profile-avatar--small" aria-hidden="true">
                  <Icon name="user" size={18} />
                </div>
                <div>
                  <strong>{state.item.protagonist}</strong>
                  {state.item.protagonistNote && <p>{state.item.protagonistNote}</p>}
                </div>
              </div>
            </section>
          )}

          <section className="moment-section">
            <h2>事件详情</h2>
            <p className="moment-detail-text">{state.item.detail || '—'}</p>
          </section>

          <section className="moment-section">
            <h2>关联活动</h2>
            <a className="related-event" href={`#event/${encodeURIComponent(state.item.eventId)}`}>
              <span className="related-event-icon">
                <Icon name="calendar" size={19} />
              </span>
              <span className="related-event-main">
                <strong>{state.item.eventTitle}</strong>
                <small>
                  {state.item.eventDate} ·{' '}
                  {state.item.eventMode === 'online'
                    ? '线上'
                    : [state.item.eventCity, state.item.eventVenue].filter(Boolean).join(' · ') || '线下'}
                </small>
              </span>
              <Icon name="chevron" size={18} />
            </a>
          </section>
        </>
      )}
    </section>
  )
}
