import { useEffect, useState, type FormEvent } from 'react'
import { MomentEditSheet } from '../components/ContentEditSheets'
import { EmojiBar, type EmojiBarUpdate } from '../components/EmojiBar'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { MomentComment, MomentDetail, MomentProtagonist } from '../types'

type MomentState =
  | { status: 'loading' }
  | { status: 'ready'; item: MomentDetail }
  | { status: 'not_found' }
  | { status: 'error' }

function dateLabel(value: string): string {
  return value.slice(0, 10).replaceAll('-', '.')
}

function authorLabel(item: MomentDetail): string {
  if (!item.authorId) return '匿名观测者'
  const name = item.authorDisplayName || '观测者'
  const uid = `#${item.authorId}`
  return name.endsWith(uid) ? name : `${name}${uid}`
}

export function MomentDetailPage({ momentId }: { momentId: string }) {
  const [state, setState] = useState<MomentState>({ status: 'loading' })
  const [commentBody, setCommentBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [manageError, setManageError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{
      ok: boolean
      item: MomentDetail
      comments?: MomentComment[]
      emojiCounts?: Record<string, number>
      topEmojis?: string[]
      myEmojis?: string[]
      myRating?: number | null
      viewer?: MomentDetail['viewer']
      ratingCount?: number
      ratingAverage?: number | null
      reactionCount?: number
      commentCount?: number
      emojiOptions?: string[]
      defaultEmojis?: string[]
      canManage?: boolean
    }>(`/api/v1/hall/${encodeURIComponent(momentId)}`)
      .then((payload) => {
        if (cancelled) return
        setState({
          status: 'ready',
          item: {
            ...payload.item,
            comments: payload.comments ?? [],
            emojiCounts: payload.emojiCounts ?? {},
            topEmojis: payload.topEmojis ?? [],
            myEmojis: payload.myEmojis ?? [],
            myRating: payload.myRating ?? null,
            viewer: payload.viewer ?? null,
            ratingCount: payload.ratingCount ?? 0,
            ratingAverage: payload.ratingAverage ?? null,
            reactionCount: payload.reactionCount ?? 0,
            commentCount: payload.commentCount ?? 0,
            emojiOptions: payload.emojiOptions ?? [],
            defaultEmojis: payload.defaultEmojis ?? [],
            canManage: Boolean(payload.canManage),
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
        score: number
      }>(`/api/v1/hall/${encodeURIComponent(momentId)}/rating`, {
        method: 'POST',
        body: JSON.stringify({ stars }),
      })
      updateItem((item) => ({
        ...item,
        myRating: payload.myRating,
        ratingCount: payload.ratingCount,
        ratingAverage: payload.ratingAverage,
        score: payload.score,
      }))
    } catch (error) {
      setActionError(error instanceof ApiError && error.status === 401 ? '请先登录后再评分。' : '评分没有保存成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  const updateEmojis = (update: EmojiBarUpdate) => {
    updateItem((item) => ({
      ...item,
      emojiCounts: update.emojiCounts,
      topEmojis: update.topEmojis,
      myEmojis: update.myEmojis,
      reactionCount: update.reactionCount,
      score: update.score,
    }))
  }

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = commentBody.trim()
    if (!body) return
    if (state.status !== 'ready' || !state.item.viewer) return
    setBusy(true)
    setActionError('')
    try {
      const payload = await apiRequest<{
        ok: boolean
        comment: MomentComment
        score: number
        commentCount: number
      }>(
        `/api/v1/hall/${encodeURIComponent(momentId)}/comments`,
        { method: 'POST', body: JSON.stringify({ body }) },
      )
      updateItem((item) => ({
        ...item,
        comments: [payload.comment, ...(item.comments ?? [])],
        score: payload.score,
        commentCount: payload.commentCount,
      }))
      setCommentBody('')
    } catch (error) {
      setActionError(error instanceof ApiError && error.status === 401 ? '请先登录后再评论。' : '评论没有发布成功，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  const claimProtagonist = async () => {
    if (state.status !== 'ready') return
    if (!state.item.viewer) {
      window.location.hash = '#profile'
      return
    }
    setBusy(true)
    setActionError('')
    try {
      const payload = await apiRequest<{
        ok: boolean
        protagonists: MomentProtagonist[]
      }>(`/api/v1/hall/${encodeURIComponent(momentId)}/protagonists/claim`, {
        method: 'POST',
      })
      updateItem((item) => ({
        ...item,
        protagonists: payload.protagonists ?? item.protagonists ?? [],
      }))
    } catch (error) {
      setActionError(
        error instanceof ApiError && error.status === 401
          ? '请先登录后再认领。'
          : '认领没有成功，请稍后再试。',
      )
    } finally {
      setBusy(false)
    }
  }

  const removeMoment = async () => {
    if (state.status !== 'ready') return
    if (
      !window.confirm(
        `确定删除神人事件「${state.item.title}」吗？关联的评分、态度和评论也会一并删除，且无法恢复。`,
      )
    ) {
      return
    }
    setManageError('')
    try {
      await apiRequest(`/api/v1/hall/${encodeURIComponent(momentId)}`, { method: 'DELETE' })
      window.location.hash = '#hall'
    } catch (error) {
      setManageError(
        error instanceof ApiError && error.status === 403
          ? '你没有权限删除这条神人事件。'
          : '删除没有成功，请稍后再试。',
      )
    }
  }

  return (
    <section className="page moment-detail-page">
      <div className="detail-topbar">
        <button type="button" className="detail-back" onClick={goBack}>
          <Icon name="back" size={18} />
          返回
        </button>
        {state.status === 'ready' && state.item.canManage && (
          <div className="detail-manage-actions">
            <button type="button" className="secondary-button" onClick={() => setEditOpen(true)}>
              <Icon name="edit" size={15} />
              修改
            </button>
            <button
              type="button"
              className="secondary-button detail-delete"
              onClick={() => void removeMoment()}
            >
              <Icon name="trash" size={15} />
              删除
            </button>
          </div>
        )}
      </div>
      {manageError && (
        <p className="form-error detail-manage-error" role="alert">
          {manageError}
        </p>
      )}

      {state.status === 'loading' && <p className="loading-line">正在读取…</p>}
      {state.status === 'not_found' && <EmptyState icon="spark" title="记录不存在" />}
      {state.status === 'error' && <EmptyState icon="spark" title="暂时无法读取" />}

      {state.status === 'ready' && (
        <>
          <article className="moment-hero">
            <p className="page-eyebrow">DEITY EVENT FILE</p>
            <div className="detail-chips">
              <span className="chip">{state.item.tag}</span>
              <span className="chip">{state.item.eventDate}</span>
            </div>
            <h1>{state.item.title}</h1>
          </article>

          <section className="moment-section moment-section--card">
            <h2>发布者</h2>
            <div className="moment-protagonist">
              {state.item.authorAvatarUrl ? (
                <img
                  className="profile-avatar profile-avatar--small profile-avatar--image"
                  src={state.item.authorAvatarUrl}
                  alt=""
                />
              ) : (
                <div className="profile-avatar profile-avatar--small" aria-hidden="true">
                  <Icon name="user" size={18} />
                </div>
              )}
              <div>
                <strong>{authorLabel(state.item)}</strong>
                <p>发布于 {dateLabel(state.item.createdAt)}</p>
              </div>
            </div>
          </section>

          <section className="moment-section moment-section--card">
            <div className="moment-section-head">
              <h2>神人</h2>
              {(() => {
                const viewer = state.item.viewer
                const alreadyClaimed =
                  Boolean(viewer?.id) &&
                  (state.item.protagonists ?? []).some((item) => item.userId === viewer?.id)
                return (
                  <button
                    type="button"
                    className="secondary-button protagonist-claim"
                    onClick={() => void claimProtagonist()}
                    disabled={busy || alreadyClaimed}
                  >
                    {!viewer ? '登录后认领' : alreadyClaimed ? '已认领' : '认领事件'}
                  </button>
                )
              })()}
            </div>
            {(state.item.protagonists ?? []).length > 0 ? (
              <div className="moment-protagonist-list">
                {(state.item.protagonists ?? []).map((item) => (
                  <div className="moment-protagonist" key={`${item.userId ?? 'name'}-${item.displayName}`}>
                    <div className="profile-avatar profile-avatar--small" aria-hidden="true">
                      <Icon name="user" size={18} />
                    </div>
                    <div>
                      <strong>
                        {item.uid && !item.displayName.endsWith(item.uid)
                          ? `${item.displayName}${item.uid}`
                          : item.displayName}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="moment-protagonist-empty">还没有登记神人。</p>
            )}
          </section>

          <section className="moment-section moment-section--card">
            <h2>事件详情</h2>
            <p className="moment-detail-text">{state.item.detail || state.item.title}</p>
            {state.item.imageUrl && (
              <img className="moment-detail-image" src={state.item.imageUrl} alt="" />
            )}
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

              {state.item.emojiOptions && state.item.emojiOptions.length > 0 && (
                <EmojiBar
                  entryId={momentId}
                  topEmojis={state.item.topEmojis ?? []}
                  emojiCounts={state.item.emojiCounts ?? {}}
                  myEmojis={state.item.myEmojis ?? []}
                  emojiOptions={state.item.emojiOptions}
                  onUpdate={updateEmojis}
                />
              )}

              {!state.item.viewer && (
                <p className="login-hint">
                  登录后才能评分、添加态度和评论。<a href="#profile">去登录</a>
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

          {editOpen && (
            <MomentEditSheet
              momentId={momentId}
              initialTitle={state.item.title}
              initialDetail={state.item.detail}
              initialTag={state.item.tag}
              initialProtagonists={state.item.protagonists ?? []}
              onClose={() => setEditOpen(false)}
              onSaved={() => window.location.reload()}
            />
          )}
        </>
      )}
    </section>
  )
}
