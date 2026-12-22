import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, apiRequest } from '../lib/api'
import type { EventInteractionData, MomentComment, Viewer } from '../types'
import { Icon } from './Icon'

const EVENT_EMOJIS = ['❤️', '👍', '🤔', '😭', '😐']

function dateLabel(value: string): string {
  return value.slice(0, 10).replaceAll('-', '.')
}

type InteractionState =
  | { status: 'loading' }
  | { status: 'ready'; data: EventInteractionData; viewer: Viewer | null }
  | { status: 'error' }

export function EventInteractions({ eventId }: { eventId: string }) {
  const [state, setState] = useState<InteractionState>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errorIsAuth, setErrorIsAuth] = useState(false)
  const [commentBody, setCommentBody] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean } & EventInteractionData>(
      `/api/v1/events/${encodeURIComponent(eventId)}/interactions`,
    )
      .then((payload) => {
        if (cancelled) return
        setState({
          status: 'ready',
          data: {
            comments: payload.comments ?? [],
            ratingCount: payload.ratingCount ?? 0,
            ratingAverage: payload.ratingAverage ?? null,
            myRating: payload.myRating ?? null,
            emojiCounts: payload.emojiCounts ?? {},
            myEmojis: payload.myEmojis ?? [],
            emojiOptions: payload.emojiOptions ?? EVENT_EMOJIS,
            reactionCount: payload.reactionCount ?? 0,
          },
          viewer: payload.viewer ?? null,
        })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [eventId])

  const update = (payload: Partial<EventInteractionData>) => {
    setState((current) =>
      current.status === 'ready'
        ? {
            ...current,
            data: {
              ...current.data,
              ...payload,
              comments: payload.comments ?? current.data.comments,
            },
          }
        : current,
    )
  }

  const showError = (errorValue: unknown, fallback: string) => {
    if (errorValue instanceof ApiError && errorValue.status === 401) {
      setError('登录后才能进行这项操作。')
      setErrorIsAuth(true)
      return
    }
    setError(fallback)
    setErrorIsAuth(false)
  }

  const rate = async (stars: number) => {
    if (state.status !== 'ready' || busy) return
    setBusy(true)
    setError('')
    setErrorIsAuth(false)
    try {
      const payload = await apiRequest<{ ok: boolean } & EventInteractionData>(
        `/api/v1/events/${encodeURIComponent(eventId)}/rating`,
        { method: 'POST', body: JSON.stringify({ stars }) },
      )
      update(payload)
    } catch (errorValue) {
      showError(errorValue, '评分没有保存成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  const toggleEmoji = async (emoji: string) => {
    if (state.status !== 'ready' || busy) return
    setBusy(true)
    setError('')
    setErrorIsAuth(false)
    try {
      const payload = await apiRequest<{ ok: boolean } & EventInteractionData>(
        `/api/v1/events/${encodeURIComponent(eventId)}/reactions`,
        { method: 'POST', body: JSON.stringify({ emoji }) },
      )
      update(payload)
    } catch (errorValue) {
      showError(errorValue, '表情没有保存成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (state.status !== 'ready' || !state.viewer || !commentBody.trim()) return
    setBusy(true)
    setError('')
    setErrorIsAuth(false)
    try {
      const payload = await apiRequest<{
        ok: boolean
        comment: MomentComment
      } & EventInteractionData>(
        `/api/v1/events/${encodeURIComponent(eventId)}/comments`,
        { method: 'POST', body: JSON.stringify({ body: commentBody.trim() }) },
      )
      update({
        ...payload,
        comments: [payload.comment, ...(payload.comments ?? [])],
      })
      setCommentBody('')
    } catch (errorValue) {
      showError(errorValue, '评论没有发布成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  if (state.status === 'loading') {
    return (
      <section className="event-section event-interactions">
        <div className="section-heading">
          <h2>评分与评论</h2>
        </div>
        <p className="loading-line">正在读取…</p>
      </section>
    )
  }

  if (state.status === 'error') {
    return (
      <section className="event-section event-interactions">
        <div className="section-heading">
          <h2>评分与评论</h2>
        </div>
        <p className="profile-empty">暂时无法读取评分与评论。</p>
      </section>
    )
  }

  const { data, viewer } = state
  const myRating = data.myRating ?? 0

  return (
    <>
      <section className="event-section event-interactions">
        <div className="section-heading">
          <h2>评分与回应</h2>
          <span>{data.ratingCount > 0 ? `${data.ratingCount} 人评分` : '还没有评分'}</span>
        </div>
        <div className="rating-card event-rating-card">
          <div className="rating-summary">
            <span>活动评分</span>
            <strong>{data.ratingAverage !== null ? data.ratingAverage.toFixed(1) : '—'}</strong>
            <small>{data.ratingCount > 0 ? '满分 5 星' : '来给出第一颗星'}</small>
          </div>
          <div className="rating-actions">
            <div className="rating-stars" aria-label="活动评分">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  className={`rating-star${myRating >= star ? ' is-active' : ''}`}
                  onClick={() => void rate(star)}
                  disabled={busy || !viewer}
                  aria-label={`${star} 星`}
                  aria-pressed={data.myRating === star}
                >
                  <Icon name="star" size={19} />
                </button>
              ))}
            </div>
            <span className="rating-my">
              {data.myRating ? `我的评分：${data.myRating} 星` : '我的评分：未评分'}
            </span>
          </div>

          <div className="event-emoji-row">
            <span className="event-emoji-label">贴表情</span>
            <div className="emoji-quick" role="group" aria-label="贴表情">
              {EVENT_EMOJIS.map((emoji) => {
                const count = data.emojiCounts[emoji] ?? 0
                const active = data.myEmojis.includes(emoji)
                return (
                  <button
                    type="button"
                    className={`emoji-button${active ? ' is-active' : ''}`}
                    key={emoji}
                    onClick={() => void toggleEmoji(emoji)}
                    disabled={busy}
                    aria-label={`用 ${emoji} 回应`}
                    aria-pressed={active}
                  >
                    <span className="emoji-glyph">{emoji}</span>
                    {count > 0 && <span className="emoji-count">{count}</span>}
                  </button>
                )
              })}
            </div>
          </div>
          {!viewer && (
            <p className="login-hint">
              登录后才能评分和贴表情。<a href="#profile">去登录</a>
            </p>
          )}
          {error && (
            <p className="emoji-error" role="status">
              {error}
              {errorIsAuth && <a href="#profile">去登录</a>}
            </p>
          )}
        </div>
      </section>

      <section className="event-section event-comments">
        <div className="section-heading">
          <h2>评论{data.comments.length ? ` ${data.comments.length}` : ''}</h2>
          <span>说说对这场活动的感受</span>
        </div>
        {viewer ? (
          <form className="comment-form" onSubmit={submitComment}>
            <textarea
              value={commentBody}
              onChange={(event) => setCommentBody(event.target.value)}
              maxLength={500}
              rows={2}
              placeholder="说说你对这场活动的感受……"
              aria-label="活动评论"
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
          {data.comments.length === 0 ? (
            <p className="profile-empty">还没有评论。</p>
          ) : (
            data.comments.map((comment) => (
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
            ))
          )}
        </div>
      </section>
    </>
  )
}
