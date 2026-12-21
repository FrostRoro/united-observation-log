import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { ApiError, apiRequest } from '../lib/api'
import type { EventItem } from '../types'

const momentTags = ['名场面', '笑死', '离谱', '温柔', '感动']
const newsTags = ['同人', '返图', '指南', '闲谈']

function eventLabel(event: EventItem): string {
  const month = Number(event.event_date.slice(5, 7))
  const day = Number(event.event_date.slice(8, 10))
  return `${month}.${day} · ${event.title}`
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return '请先登录后再投稿。'
    if (error.code === 'invalid_input') return '请检查填写内容。'
    if (error.code === 'event_not_found') return '关联活动不存在。'
    if (error.code === 'event_unavailable') return '关联活动已下架。'
  }
  return '投稿没有提交成功，请稍后再试。'
}

function SheetShell({
  eyebrow,
  title,
  intro,
  onClose,
  onSubmit,
  busy,
  error,
  submitLabel,
  children,
}: {
  eyebrow: string
  title: string
  intro: string
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  busy: boolean
  error: string
  submitLabel: string
  children: ReactNode
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div className="sheet-layer is-open">
      <div className="sheet-backdrop" onClick={onClose} />
      <section className="profile-sheet submit-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <p className="page-eyebrow">{eyebrow}</p>
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <Icon name="close" size={17} />
          </button>
        </header>
        <p className="submit-intro">{intro}</p>
        <form className="sheet-form" onSubmit={onSubmit}>
          {children}
          {error && (
            <p className="form-error" role="alert">
              {error}
              {error.includes('登录') && (
                <a href="#profile" onClick={onClose}>
                  去登录
                </a>
              )}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? '正在提交…' : submitLabel}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  )
}

export function MomentSubmitSheet({
  initialEventId,
  onClose,
  onSubmitted,
}: {
  initialEventId?: string
  onClose: () => void
  onSubmitted: (message: string) => void
}) {
  const [events, setEvents] = useState<EventItem[]>([])
  const [eventId, setEventId] = useState(initialEventId ?? '')
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [tag, setTag] = useState('名场面')
  const [anonymous, setAnonymous] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; items: EventItem[] }>('/api/v1/events')
      .then((payload) => {
        if (cancelled) return
        const list = payload.items
        setEvents(list)
        setEventId((current) => {
          if (current && list.some((event) => event.id === current)) return current
          return list[0]?.id ?? ''
        })
      })
      .catch(() => {
        if (!cancelled) setError('活动列表读取失败。')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    if (!eventId) {
      setError('请选择关联活动。')
      return
    }
    if (title.trim().length < 4) {
      setError('请至少写 4 个字，把这件事说清楚。')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiRequest<{ ok: boolean }>('/api/v1/submissions/moment', {
        method: 'POST',
        body: JSON.stringify({
          eventId,
          title: title.trim(),
          body: detail.trim(),
          tag,
          anonymous,
        }),
      })
      onSubmitted('投稿已提交，等待管理员审核。')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetShell
      eyebrow="SUBMIT A MOMENT"
      title="投稿名场面"
      intro="写下活动里发生的一件具体的事，并关联到那场活动。通过审核后，它会进入神人榜。"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel="提交投稿"
    >
      <label className="field">
        <span>关联活动</span>
        <select value={eventId} onChange={(event) => setEventId(event.target.value)} required>
          {events.length === 0 && <option value="">正在读取活动…</option>}
          {events.map((event) => (
            <option value={event.id} key={event.id}>
              {eventLabel(event)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>发生了什么</span>
        <textarea
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          rows={4}
          placeholder="例如：谢幕时全场打开手机手电筒，像一条突然展开的星轨。"
          required
        />
        <small className="char-count">{title.length}/120</small>
      </label>

      <label className="field">
        <span>补充细节（可选）</span>
        <textarea
          value={detail}
          onChange={(event) => setDetail(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="还想补充哪些经过？"
        />
      </label>

      <div className="field">
        <span>事件标签</span>
        <div className="tag-options">
          {momentTags.map((item) => (
            <label className="tag-option" key={item}>
              <input
                type="radio"
                name="moment-tag"
                value={item}
                checked={tag === item}
                onChange={() => setTag(item)}
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </div>

      <label className="check-row">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(event) => setAnonymous(event.target.checked)}
        />
        <span>匿名投稿（不在页面显示观测员编号）</span>
      </label>
    </SheetShell>
  )
}

export function NewsSubmitSheet({
  onClose,
  onSubmitted,
}: {
  onClose: () => void
  onSubmitted: (message: string) => void
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState('同人')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    if (title.trim().length < 4) {
      setError('标题至少需要 4 个字。')
      return
    }
    if (body.trim().length < 4) {
      setError('正文至少需要 4 个字。')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiRequest<{ ok: boolean }>('/api/v1/submissions/news', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), body: body.trim(), category }),
      })
      onSubmitted('投稿已提交，等待管理员审核。')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetShell
      eyebrow="COMMUNITY POST"
      title="投稿社区动态"
      intro="分享一次观测日常、返图、手账或同人企划。通过审核后，它会出现在社区动态中。"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel="提交投稿"
    >
      <label className="field">
        <span>标题</span>
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={40}
          placeholder="用一句话概括这条动态"
          required
        />
      </label>

      <label className="field">
        <span>正文</span>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={800}
          rows={6}
          placeholder="写下你想和观测者们分享的内容……"
          required
        />
        <small className="char-count">{body.length}/800</small>
      </label>

      <div className="field">
        <span>标签</span>
        <div className="tag-options">
          {newsTags.map((item) => (
            <label className="tag-option" key={item}>
              <input
                type="radio"
                name="news-tag"
                value={item}
                checked={category === item}
                onChange={() => setCategory(item)}
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </div>
    </SheetShell>
  )
}
