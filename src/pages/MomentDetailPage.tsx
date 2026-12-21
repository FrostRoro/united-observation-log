import { useEffect, useState, type FormEvent } from 'react'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { MomentComment, MomentDetail, ReactionKind } from '../types'

type MomentState =
  | { status: 'loading' }
  | { status: 'ready'; item: MomentDetail }
  | { status: 'not_found' }
  | { status: 'error' }

const reactionOptions: Array<{ kind: ReactionKind; label: string }> = [
  { kind: 'laugh', label: '笑死' },
  { kind: 'iconic', label: '名场面' },
  { kind: 'moved', label: '感动' },
]

function dateLabel(value: string): string {
  return value.slice(0, 10).replaceAll('-', '.')
}

export function MomentDetailPage({ momentId }: { momentId: string }) {
  const [state, setState] = useState<MomentState>({ status: 'loading' })
  const [commentBody, setCommentBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{
      ok: boolean
      item: MomentDetail
      comments?: MomentComment[]
      reactionCounts?: MomentDetail['reactionCounts']
      myRating?: number | null
      myReactions?: ReactionKind[]
      viewer?: MomentDetail['viewer']
      ratingCount?: number
      ratingAverage?: number | null
    }>(`/api/v1/hall/${encodeURIComponent(momentId)}`)
      .then((payload) => {
        if (cancelled) return
        setState({
          status: 'ready',
          item: {
            ...payload.item,
            comments: payload.comments ?? [],
            reactionCounts: payload.reactionCounts ?? { laugh: 0, iconic: 0, moved: 0 },
            myRating: payload.myRating ?? null,
            myReactions: payload.myReactions ?? [],
            viewer: payload.viewer ?? null,
            ratingCount: payload.ratingCount ?? 0,
            ratingAverage: payload.ratingAverage ?? null,
          },
        })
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

  const updateItem = (updater: (item: MomentDetail) => MomentDetail) => {
    setState((current) => (current.status === 'ready' ? { status: 'ready', item: updater(current.item) } : current))
  }

  const rate = async (stars: number) => {
    if (state.status !== 'ready' || !state.item.viewer) return
    setBusy(true)
    setActionError('')
    try {
      const payload = await apiRequest<{
        ok: boolean
        myRating: number
        ratingCount: number
        ratingAverage: number | null
      }>(`/api/v1/hall/${encodeURIComponent(momentId)}/rating`, {
        method: 'POST',
        body: JSON.stringify({ stars }),
      })
      updateItem((item) => ({
        ...item,
        myRating: payload.myRating,
        ratingCount: payload.ratingCount,
        ratingAverage: payload.ratingAverage,
      }))
    } catch (error) {
      setActionError(error instanceof ApiError && error.status === 401 ? '请先登录后再评分。' : '评分没有保存成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  const toggleReaction = async (kind: ReactionKind) => {
    if (state.status !== 'ready' || !state.item.viewer) return
    setBusy(true)
    setActionError('')
    try {
      const payload = await apiRequest<{
        ok: boolean
        reactionCounts: MomentDetail['reactionCounts']
        myReactions: ReactionKind[]
      }>(`/api/v1/hall/${encodeURIComponent(momentId)}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ kind }),
      })
      updateItem((item) => ({
        ...item,
        reactionCounts: payload.reactionCounts,
        myReactions: payload.myReactions,
      }))
    } catch (error) {
      setActionError(error instanceof ApiError && error.status === 401 ? '请先登录后再表态。' : '表态没有保存成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = commentBody.trim()
    if (!body) return
    if (state.status !== 'ready' || !state.item.viewer) return
    setBusy(true)
    setActionError('')
    try {
      const payload = await apiRequest<{ ok: boolean; comment: MomentComment }>(
        `/api/v1/hall/${encodeURIComponent(momentId)}/comments`,
        { method: 'POST', body: JSON.stringify({ body }) },
      )
      updateItem((item) => ({
        ...item,
        comments: [payload.comment, ...(item.comments ?? [])],
      }))
      setCommentBody('')
    } catch (error) {
      setActionError(error instanceof ApiError && error.status === 401 ? '请先登录后再评论。' : '评论没有发布成功，请稍后再试。')
    } finally {
      setBusy(false)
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
            <p className="moment-detail-text">{state.item.detail || state.item.title}</p>
          </section>

          <section className="moment-section">
            <h2>评分与回应</h2>
            <div className="rating-card">
              <div className="rating-summary">
                <span>神人指数</span>
                <strong>{state.item.score.toFixed(1)}</strong>
                <small>
                  {typeof state.item.ratingCount === 'number' && state.item.ratingCount > 0
                    ? `${state.item.ratingCount} 人评分`
                    : '还没有人评分'}
                  {typeof state.item.ratingAverage === 'number'
                    ? ` · 平均 ${state.item.ratingAverage.toFixed(1)}`
                    : ''}
                </small>
              </div>

              <div className="rating-actions">
                <div className="rating-stars" aria-label="评分">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      className={`rating-star${
                        (state.item.myRating ?? 0) >= star ? ' is-active' : ''
                      }`}
                      onClick={() => rate(star)}
                      disabled={busy || !state.item.viewer}
                      aria-label={`${star} 星`}
                      aria-pressed={state.item.myRating === star}
                    >
                      <Icon name="star" size={19} />
                    </button>
                  ))}
                </div>
                <span className="rating-my">
                  {state.item.myRating ? `我的评分：${state.item.myRating} 星` : '我的评分：未评分'}
                </span>
              </div>

              <div className="reaction-row">
                {reactionOptions.map((option) => {
                  const count = state.item.reactionCounts?.[option.kind] ?? 0
                  const active = state.item.myReactions?.includes(option.kind) ?? false
                  return (
                    <button
                      type="button"
                      key={option.kind}
                      className={`reaction-button${active ? ' is-active' : ''}`}
                      onClick={() => toggleReaction(option.kind)}
                      disabled={busy || !state.item.viewer}
                      aria-pressed={active}
                    >
                      <Icon name="spark" size={14} />
                      {option.label}
                      <span>{count}</span>
                    </button>
                  )
                })}
              </div>

              {!state.item.viewer && (
                <p className="login-hint">
                  登录后才能评分、表态和评论。<a href="#profile">去登录</a>
                </p>
              )}
              {actionError && (
                <p className="form-error" role="alert">
                  {actionError}
                </p>
              )}
            </div>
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

          <section className="moment-section">
            <h2>评论{state.item.comments?.length ? ` ${state.item.comments.length}` : ''}</h2>
            {state.item.viewer ? (
              <form className="comment-form" onSubmit={submitComment}>
                <textarea
                  value={commentBody}
                  onChange={(event) => setCommentBody(event.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="说点什么……只评事件，不评价个人"
                  aria-label="评论内容"
                />
                <button type="submit" className="primary-button" disabled={busy || !commentBody.trim()}>
                  发布
                </button>
              </form>
            ) : (
              <p className="login-hint">
                登录后才能评论。<a href="#profile">去登录</a>
              </p>
            )}
            <div className="comment-list">
              {(state.item.comments ?? []).map((comment) => (
                <article className="comment-item" key={comment.id}>
                  <span className="comment-avatar" aria-hidden="true">
                    {(comment.userName || '观').slice(0, 1)}
                  </span>
                  <div>
                    <strong>{comment.userName || '观测者'}</strong>
                    <small>{dateLabel(comment.createdAt)}</small>
                    <p>{comment.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </section>
  )
}
