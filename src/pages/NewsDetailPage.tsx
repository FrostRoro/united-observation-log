import { useEffect, useState } from 'react'
import Lightbox from 'yet-another-react-lightbox'
import 'yet-another-react-lightbox/styles.css'
import { NewsEditSheet } from '../components/ContentEditSheets'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { NewsDetail } from '../types'

type NewsState =
  | { status: 'loading' }
  | { status: 'ready'; item: NewsDetail; canManage: boolean }
  | { status: 'not_found' }
  | { status: 'error' }

function communityAuthorLabel(item: NewsDetail): string {
  if (!item.author_id) return '匿名观测者'
  const name = item.authorDisplayName || '观测者'
  const uid = `#${item.author_id}`
  return name.endsWith(uid) ? name : `${name}${uid}`
}

function parseImages(raw?: string): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function NewsDetailPage({ newsId }: { newsId: string }) {
  const [state, setState] = useState<NewsState>({ status: 'loading' })
  const [editOpen, setEditOpen] = useState(false)
  const [manageError, setManageError] = useState('')
  const [imageIndex, setImageIndex] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; item: NewsDetail; canManage?: boolean }>(
      `/api/v1/news/${encodeURIComponent(newsId)}`,
    )
      .then((payload) => {
        if (!cancelled) {
          setState({
            status: 'ready',
            item: payload.item,
            canManage: Boolean(payload.canManage),
          })
        }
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
  }, [newsId])

  const detailImages = state.status === 'ready' ? parseImages(state.item.images) : []

  const goBack = () => {
    if (window.history.length > 1) window.history.back()
    else window.location.hash = '#news'
  }

  const removeNews = async () => {
    if (state.status !== 'ready') return
    if (!window.confirm(`确定删除资讯「${state.item.title}」吗？删除后无法恢复。`)) return
    setManageError('')
    try {
      await apiRequest(`/api/v1/news/${encodeURIComponent(newsId)}`, { method: 'DELETE' })
      window.location.hash = '#news'
    } catch (error) {
      setManageError(
        error instanceof ApiError && error.status === 403
          ? '你没有权限删除这条资讯。'
          : '删除没有成功，请稍后再试。',
      )
    }
  }

  return (
    <section className="page news-detail-page">
      <div className="detail-topbar">
        <button type="button" className="detail-back" onClick={goBack}>
          <Icon name="back" size={18} />
          返回
        </button>
        {state.status === 'ready' && state.canManage && (
          <div className="detail-manage-actions">
            <button type="button" className="secondary-button" onClick={() => setEditOpen(true)}>
              <Icon name="edit" size={15} />
              修改
            </button>
            <button
              type="button"
              className="secondary-button detail-delete"
              onClick={() => void removeNews()}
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
      {state.status === 'not_found' && <EmptyState icon="news" title="资讯不存在" />}
      {state.status === 'error' && <EmptyState icon="news" title="暂时无法读取" />}

      {state.status === 'ready' && (
        <article className="news-article">
          {state.item.section === 'activity' ? (
            <>
              <p className="page-eyebrow">OFFICIAL BULLETIN</p>
              <h1>{state.item.title}</h1>
              <div className="news-article-meta">
                <span className="chip">{state.item.category}</span>
                <span className="chip">{state.item.character_tag || '综合'}</span>
                <span>{state.item.source || '联合观测日志'}</span>
                <span>{state.item.published_at.slice(0, 10)}</span>
              </div>
            </>
          ) : (
            <>
              <div className="community-post-author">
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
                  <strong>{communityAuthorLabel(state.item)}</strong>
                  <span>{state.item.published_at.slice(0, 10)}</span>
                </div>
              </div>
              <h1>{state.item.title}</h1>
              <div className="news-article-meta">
                <span className="chip">{state.item.category}</span>
                <span className="chip">{state.item.character_tag || '综合'}</span>
              </div>
            </>
          )}
          {state.item.section === 'activity' && state.item.cover_url && (
            <img className="news-article-cover" src={state.item.cover_url} alt="" />
          )}
          <p className="news-article-body">{state.item.body || state.item.excerpt}</p>
          {state.item.section === 'community' && detailImages.length > 0 && (
            <div className="friend-image-grid">
              {detailImages.map((url, index) => (
                <button
                  key={`${url}-${index}`}
                  type="button"
                  className="friend-image-button"
                  onClick={() => setImageIndex(index)}
                  aria-label={`查看第 ${index + 1} 张大图`}
                >
                  <img src={url} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </article>
      )}

      {imageIndex !== null && detailImages.length > 0 && (
        <Lightbox
          open
          index={imageIndex}
          close={() => setImageIndex(null)}
          slides={detailImages.map((src) => ({ src }))}
        />
      )}

      {state.status === 'ready' && editOpen && (
        <NewsEditSheet
          news={state.item}
          onClose={() => setEditOpen(false)}
          onSaved={() => window.location.reload()}
        />
      )}
    </section>
  )
}
