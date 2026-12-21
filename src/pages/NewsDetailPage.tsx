import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { NewsDetail } from '../types'

type NewsState =
  | { status: 'loading' }
  | { status: 'ready'; item: NewsDetail }
  | { status: 'not_found' }
  | { status: 'error' }

export function NewsDetailPage({ newsId }: { newsId: string }) {
  const [state, setState] = useState<NewsState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; item: NewsDetail }>(`/api/v1/news/${encodeURIComponent(newsId)}`)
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
  }, [newsId])

  const goBack = () => {
    if (window.history.length > 1) window.history.back()
    else window.location.hash = '#news'
  }

  return (
    <section className="page news-detail-page">
      <button type="button" className="detail-back" onClick={goBack}>
        <Icon name="back" size={18} />
        返回
      </button>

      {state.status === 'loading' && <p className="loading-line">正在读取…</p>}
      {state.status === 'not_found' && <EmptyState icon="news" title="资讯不存在" />}
      {state.status === 'error' && <EmptyState icon="news" title="暂时无法读取" />}

      {state.status === 'ready' && (
        <article className="news-article">
          <p className="page-eyebrow">
            {state.item.section === 'activity' ? 'OFFICIAL BULLETIN' : 'COMMUNITY POST'}
          </p>
          <h1>{state.item.title}</h1>
          <div className="news-article-meta">
            <span className="chip">{state.item.category}</span>
            <span className="chip">{state.item.character_tag || '综合'}</span>
            <span>{state.item.source || '联合观测日志'}</span>
            <span>{state.item.published_at.slice(0, 10)}</span>
          </div>
          <p className="news-article-body">{state.item.body || state.item.excerpt}</p>
        </article>
      )}
    </section>
  )
}
