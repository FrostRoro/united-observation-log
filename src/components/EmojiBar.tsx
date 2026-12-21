import { useEffect, useState } from 'react'
import { ApiError, apiRequest } from '../lib/api'
import { Icon } from './Icon'

export interface EmojiBarUpdate {
  emojiCounts: Record<string, number>
  topEmojis: string[]
  myEmojis: string[]
  reactionCount: number
  score: number
}

export function EmojiBar({
  entryId,
  topEmojis,
  emojiCounts,
  myEmojis,
  emojiOptions,
  onUpdate,
}: {
  entryId: string
  topEmojis: string[]
  emojiCounts: Record<string, number>
  myEmojis: string[]
  emojiOptions: string[]
  onUpdate: (update: EmojiBarUpdate) => void
}) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errorIsAuth, setErrorIsAuth] = useState(false)

  useEffect(() => {
    if (!pickerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pickerOpen])

  const toggle = async (emoji: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    setErrorIsAuth(false)
    try {
      const payload = await apiRequest<{ ok: boolean } & EmojiBarUpdate>(
        `/api/v1/hall/${encodeURIComponent(entryId)}/reactions`,
        { method: 'POST', body: JSON.stringify({ emoji }) },
      )
      onUpdate({
        emojiCounts: payload.emojiCounts,
        topEmojis: payload.topEmojis,
        myEmojis: payload.myEmojis,
        reactionCount: payload.reactionCount,
        score: payload.score,
      })
      setPickerOpen(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError('登录后才能贴表情。')
        setErrorIsAuth(true)
      } else {
        setError('表情没有保存成功，请稍后再试。')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="emoji-bar">
      <div className="emoji-quick" role="group" aria-label="贴表情">
        {topEmojis.map((emoji) => {
          const count = emojiCounts[emoji] ?? 0
          const active = myEmojis.includes(emoji)
          return (
            <button
              type="button"
              key={emoji}
              className={`emoji-button${active ? ' is-active' : ''}`}
              onClick={() => toggle(emoji)}
              disabled={busy}
              aria-label={`用 ${emoji} 回应`}
              aria-pressed={active}
            >
              <span className="emoji-glyph">{emoji}</span>
              {count > 0 && <span className="emoji-count">{count}</span>}
            </button>
          )
        })}
        <button
          type="button"
          className="emoji-plus"
          onClick={() => setPickerOpen((current) => !current)}
          aria-label="选择其他表情"
          aria-expanded={pickerOpen}
        >
          <Icon name="plus" size={15} />
        </button>
      </div>

      {pickerOpen && (
        <div className="emoji-picker" role="group" aria-label="选择其他表情">
          {emojiOptions.map((emoji) => {
            const active = myEmojis.includes(emoji)
            return (
              <button
                type="button"
                key={emoji}
                className={`emoji-picker-item${active ? ' is-active' : ''}`}
                onClick={() => toggle(emoji)}
                disabled={busy}
                aria-label={`用 ${emoji} 回应`}
                aria-pressed={active}
              >
                {emoji}
              </button>
            )
          })}
        </div>
      )}

      {error && (
        <p className="emoji-error" role="status">
          {error}
          {errorIsAuth && <a href="#profile">去登录</a>}
        </p>
      )}
    </div>
  )
}
