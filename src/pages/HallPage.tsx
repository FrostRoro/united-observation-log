import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { EmojiBar, type EmojiBarUpdate } from '../components/EmojiBar'
import { PageHeader } from '../components/PageHeader'
import { MomentSubmitSheet } from '../components/SubmissionSheet'
import { apiRequest } from '../lib/api'
import type { HallItem } from '../types'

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

  return (
    <section className="page hall-page">
      <PageHeader eyebrow="HALL OF MOMENTS" title="神人榜" />

      <section className="hall-cta">
        <div>
          <p className="page-eyebrow">SUBMIT A MOMENT</p>
          <h2>发现了一个值得记下的名场面？</h2>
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

      {state.status === 'loading' && <p className="loading-line">正在读取…</p>}

      {state.status === 'error' && <EmptyState icon="spark" title="暂时无法读取" />}

      {state.status === 'ready' && state.items.length === 0 && (
        <EmptyState icon="spark" title="神人榜还是空的" />
      )}

      {state.status === 'ready' && state.items.length > 0 && (
        <div className="hall-list">
          {state.items.map((item, index) => (
            <article className="hall-card" key={item.id}>
              <a
                className="hall-card-main"
                href={`#moment/${encodeURIComponent(item.id)}`}
                aria-label={`查看 ${item.title}`}
              >
                <span className="hall-rank">{pad2(index + 1)}</span>
                <span className="hall-main">
                  <span className="event-tags">
                    <span className="tag tag--fan">{item.tag}</span>
                  </span>
                  <span className="hall-title">{item.title}</span>
                  <span className="hall-meta">
                    {item.eventTitle} · {item.eventDate}
                  </span>
                  <span className="hall-reactions">
                    {typeof item.ratingCount === 'number' && (
                      <span>{item.ratingCount} 人评分</span>
                    )}
                    {typeof item.commentCount === 'number' && (
                      <span>{item.commentCount} 条评论</span>
                    )}
                  </span>
                </span>
                <span className="hall-score">
                  <small>神人指数</small>
                  <b>{item.score.toFixed(1)}</b>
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
          ))}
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
