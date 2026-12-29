import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CharacterPicker } from './CharacterPicker'
import { Icon } from './Icon'
import { ImageUploadField } from './ImageUploadField'
import { PLACE_SEARCH_HINT, PlaceSearch } from './PlaceSearch'
import { ApiError, apiRequest } from '../lib/api'
import type { EventItem } from '../types'

const momentTags = ['难绷', '感动']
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
  const [tag, setTag] = useState('难绷')
  const [tagOptions, setTagOptions] = useState<string[]>(momentTags)
  const [customTagOpen, setCustomTagOpen] = useState(false)
  const [customTag, setCustomTag] = useState('')
  const [tagError, setTagError] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [images, setImages] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [viewer, setViewer] = useState<{ uid: string; displayName: string } | null>(null)
  const [protagonists, setProtagonists] = useState<
    Array<{ userId: string | null; uid: string; displayName: string }>
  >([])
  const [protagonistName, setProtagonistName] = useState('')
  const [protagonistError, setProtagonistError] = useState('')
  const [userQuery, setUserQuery] = useState('')
  const [userResults, setUserResults] = useState<Array<{ uid: string; displayName: string }>>([])
  const [userSearched, setUserSearched] = useState(false)
  const [userSearchBusy, setUserSearchBusy] = useState(false)
  const [userSearchError, setUserSearchError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; user: { uid: string; displayName: string } }>('/api/v1/me')
      .then((payload) => {
        if (!cancelled) {
          setViewer({ uid: payload.user.uid, displayName: payload.user.displayName })
        }
      })
      .catch(() => {
        if (!cancelled) setViewer(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const searchUsers = async () => {
    const keyword = userQuery.trim()
    if (!keyword) {
      setUserSearchError('请输入昵称或 UID。')
      return
    }
    setUserSearchBusy(true)
    setUserSearchError('')
    setUserSearched(false)
    try {
      const payload = await apiRequest<{
        ok: boolean
        users: Array<{ uid: string; displayName: string }>
      }>(`/api/v1/users/search?q=${encodeURIComponent(keyword)}`)
      setUserResults(payload.users ?? [])
      setUserSearched(true)
    } catch {
      setUserResults([])
      setUserSearchError('用户搜索暂时不可用，可以直接填写名称。')
    } finally {
      setUserSearchBusy(false)
    }
  }

  const addProtagonistUser = (user: { uid: string; displayName: string }) => {
    const userId = user.uid.replace(/^#/, '')
    setProtagonistError('')
    setProtagonists((current) =>
      current.some((item) => item.userId === userId)
        ? current
        : [...current, { userId, uid: user.uid, displayName: user.displayName }],
    )
  }

  const addProtagonistName = () => {
    const value = protagonistName.trim()
    if (!value) {
      setProtagonistError('请输入名称，或从搜索结果中选择用户。')
      return
    }
    if (Array.from(value).length > 20) {
      setProtagonistError('名称最多 20 个字。')
      return
    }
    setProtagonistError('')
    setProtagonists((current) =>
      current.some((item) => !item.userId && item.displayName === value)
        ? current
        : [...current, { userId: null, uid: '', displayName: value }],
    )
    setProtagonistName('')
  }

  const addCustomTag = () => {
    const value = customTag.trim()
    const length = Array.from(value).length
    if (value === '名场面') {
      setTagError('请使用新的标签名称。')
      return
    }
    if (length < 2 || length > 4 || /\s/.test(value)) {
      setTagError('自定义标签需要 2 到 4 个字。')
      return
    }
    setTagOptions((current) => (current.includes(value) ? current : [...current, value]))
    setTag(value)
    setCustomTag('')
    setCustomTagOpen(false)
    setTagError('')
  }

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
      const result = await apiRequest<{ ok: boolean; status?: string }>('/api/v1/submissions/moment', {
        method: 'POST',
        body: JSON.stringify({
          eventId,
          title: title.trim(),
          body: detail.trim(),
          tag,
          anonymous,
          protagonists: protagonists.map((item) =>
            item.userId ? { userId: item.userId } : { name: item.displayName },
          ),
          imageUrl: images[0] ?? '',
        }),
      })
      onSubmitted(
        result.status === 'published'
          ? '神人事件已发布。'
          : '投稿已提交，等待管理员审核。',
      )
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetShell
      eyebrow="SUBMIT A DEITY EVENT"
      title="投稿神人事件"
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
          {tagOptions.map((item) => (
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
          <button
            type="button"
            className="tag-add"
            onClick={() => {
              setCustomTagOpen((current) => !current)
              setTagError('')
            }}
            aria-label="自定义标签"
            aria-expanded={customTagOpen}
          >
            +
          </button>
        </div>
        {customTagOpen && (
          <div className="custom-tag-row">
            <input
              type="text"
              value={customTag}
              onChange={(event) => setCustomTag(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addCustomTag()
                }
              }}
              maxLength={4}
              placeholder="输入 2–4 个字"
              aria-label="自定义标签"
            />
            <button type="button" className="secondary-button" onClick={addCustomTag}>
              添加
            </button>
          </div>
        )}
        {tagError && <p className="form-error">{tagError}</p>}
      </div>

      <ImageUploadField
        value={images}
        onChange={setImages}
        max={1}
        label="图片（可选）"
        buttonText="上传图片"
        hint="可上传一张与事件相关的图片。"
      />

      <div className="field protagonist-field">
        <span>神人（可添加多个，可不填）</span>
        {protagonists.length > 0 && (
          <div className="protagonist-list">
            {protagonists.map((item) => (
              <div className="protagonist-selected" key={`${item.userId ?? 'name'}-${item.displayName}`}>
                <strong>
                  {item.userId && item.uid && !item.displayName.endsWith(item.uid)
                    ? `${item.displayName}${item.uid}`
                    : item.displayName}
                </strong>
                <button
                  type="button"
                  onClick={() =>
                    setProtagonists((current) =>
                      current.filter((entry) =>
                        item.userId ? entry.userId !== item.userId : entry.displayName !== item.displayName,
                      ),
                    )
                  }
                >
                  移除
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="protagonist-search-row">
          {viewer && (
            <button
              type="button"
              className="secondary-button protagonist-self"
              onClick={() => addProtagonistUser(viewer)}
              disabled={protagonists.some((item) => item.userId === viewer.uid.replace(/^#/, ''))}
            >
              选择自己
            </button>
          )}
          <input
            type="text"
            value={userQuery}
            onChange={(event) => setUserQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void searchUsers()
              }
            }}
            maxLength={40}
            placeholder="搜索昵称或 UID"
            aria-label="搜索神人用户"
          />
          <button
            type="button"
            className="secondary-button protagonist-search"
            onClick={() => void searchUsers()}
            disabled={userSearchBusy}
          >
            {userSearchBusy ? '搜索中…' : '搜索'}
          </button>
        </div>
        {userSearchError && <p className="form-error">{userSearchError}</p>}
        {userSearched && userResults.length === 0 && !userSearchError && (
          <p className="protagonist-hint">没有找到用户，可以直接填写名称。</p>
        )}
        {userResults.length > 0 && (
          <div className="user-results">
            {userResults.map((user) => {
              const added = protagonists.some(
                (item) => item.userId === user.uid.replace(/^#/, ''),
              )
              return (
                <button
                  type="button"
                  className="user-result"
                  key={user.uid}
                  disabled={added}
                  onClick={() => {
                    addProtagonistUser(user)
                    setUserResults([])
                    setUserQuery('')
                    setUserSearched(false)
                  }}
                >
                  <span>{user.displayName}</span>
                  <small>{added ? '已添加' : user.uid}</small>
                </button>
              )
            })}
          </div>
        )}
        <div className="protagonist-custom-row">
          <input
            type="text"
            value={protagonistName}
            onChange={(event) => setProtagonistName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addProtagonistName()
              }
            }}
            maxLength={20}
            placeholder="搜不到？直接填写名称"
            aria-label="神人名称"
          />
          <button
            type="button"
            className="secondary-button"
            onClick={addProtagonistName}
          >
            添加
          </button>
        </div>
        {protagonistError && <p className="form-error">{protagonistError}</p>}
      </div>

      <label className="check-row">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(event) => setAnonymous(event.target.checked)}
        />
        <span>匿名投稿（不在页面显示观测者编号）</span>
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
  const [images, setImages] = useState<string[]>([])
  const [category, setCategory] = useState('同人')
  const [characters, setCharacters] = useState<string[]>([])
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
      const result = await apiRequest<{ ok: boolean; status?: string }>('/api/v1/submissions/news', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), body: body.trim(), category, characters, images }),
      })
      onSubmitted(
        result.status === 'published'
          ? '动态已发布。'
          : '投稿已提交，等待管理员审核。',
      )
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

      <CharacterPicker value={characters} onChange={setCharacters} label="相关角色（可多选）" />

      <ImageUploadField
        value={images}
        onChange={setImages}
        max={9}
        label="图片（最多 9 张）"
        buttonText="上传图片"
        hint="首页和列表显示首图，详情页按多图展示。"
      />
    </SheetShell>
  )
}

export function EventSubmitSheet({
  onClose,
  onSubmitted,
}: {
  onClose: () => void
  onSubmitted: (message: string) => void
}) {
  const [title, setTitle] = useState('')
  const [cover, setCover] = useState<string[]>([])
  const [category, setCategory] = useState<'official' | 'fan'>('fan')
  const [mode, setMode] = useState<'online' | 'offline'>('offline')
  const [eventDate, setEventDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [city, setCity] = useState('')
  const [venue, setVenue] = useState('')
  const [host, setHost] = useState('')
  const [description, setDescription] = useState('')
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [groupName, setGroupName] = useState('')
  const [groupNumber, setGroupNumber] = useState('')
  const [groupLink, setGroupLink] = useState('')
  const [characters, setCharacters] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    const hasLat = lat.trim() !== ''
    const hasLng = lng.trim() !== ''
    if (hasLat !== hasLng) {
      setError('经纬度需要同时填写，或都留空。')
      return
    }
    if (hasLat && (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)))) {
      setError('经纬度需要填写有效数字。')
      return
    }
    if (category === 'fan' && (groupName.trim() || groupNumber.trim() || groupLink.trim())) {
      if (!groupName.trim() || !/^\d{5,12}$/.test(groupNumber.trim())) {
        setError('活动群需要填写群名称和 5–12 位群号。')
        return
      }
    }
    setBusy(true)
    setError('')
    try {
      const result = await apiRequest<{ ok: boolean; id: string; status: string }>('/api/v1/submissions/event', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          mode,
          eventDate,
          startTime,
          endTime,
          city: city.trim(),
          venue: venue.trim(),
          host: host.trim(),
          lat: hasLat ? Number(lat) : undefined,
          lng: hasLng ? Number(lng) : undefined,
          groupName: category === 'fan' ? groupName.trim() : '',
          groupNumber: category === 'fan' ? groupNumber.trim() : '',
          groupLink: category === 'fan' ? groupLink.trim() : '',
          characters,
          coverUrl: cover[0] ?? '',
        }),
      })
      onSubmitted(
        result.status === 'published'
          ? '活动已发布。'
          : '活动已提交，后台审核通过后会出现在活动日历。',
      )
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) setError('请先登录后再投稿。')
        else if (err.code === 'invalid_input') setError('请检查填写内容，尤其是活动群和经纬度。')
        else setError('活动没有提交成功，请稍后再试。')
      } else {
        setError('活动没有提交成功，请稍后再试。')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetShell
      eyebrow="SUBMIT EVENT"
      title="发布活动"
      intro="提交后会进入后台审核，审核通过后展示在活动日历和时间轴。"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel="提交审核"
    >
      <label className="field">
        <span>活动标题</span>
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          minLength={4}
          required
        />
      </label>

      <ImageUploadField
        value={cover}
        onChange={setCover}
        max={1}
        label="活动封面"
        buttonText="上传封面"
        hint="上传后可裁剪 16:9 封面，裁出详情页头图显示的部分。"
        crop
      />
      <div className="form-grid-two">
        <label className="field">
          <span>类型</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as 'official' | 'fan')}
          >
            <option value="official">官方</option>
            <option value="fan">同人</option>
          </select>
        </label>
        <label className="field">
          <span>形式</span>
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as 'online' | 'offline')}
          >
            <option value="offline">线下</option>
            <option value="online">线上</option>
          </select>
        </label>
      </div>
      <div className="form-grid-three">
        <label className="field">
          <span>日期</span>
          <input
            type="date"
            value={eventDate}
            onChange={(event) => setEventDate(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>开始</span>
          <input
            type="time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
          />
        </label>
        <label className="field">
          <span>结束</span>
          <input
            type="time"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
          />
        </label>
      </div>
      <div className="field">
        <span>搜索地点（自动填入场地和经纬度）</span>
        <PlaceSearch
          onSelect={(place) => {
            setVenue(place.name)
            if (!city.trim()) setCity(place.address)
            setLat(String(place.lat))
            setLng(String(place.lng))
          }}
        />
        <p className="place-search-hint">{PLACE_SEARCH_HINT}</p>
      </div>
      <div className="form-grid-two">
        <label className="field">
          <span>城市（线上可留空）</span>
          <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={60} />
        </label>
        <label className="field">
          <span>场地（线上可留空）</span>
          <input value={venue} onChange={(event) => setVenue(event.target.value)} maxLength={120} />
        </label>
      </div>
      <label className="field">
        <span>主办方（可选）</span>
        <input value={host} onChange={(event) => setHost(event.target.value)} maxLength={120} />
      </label>
      <label className="field">
        <span>活动介绍</span>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={4}
          maxLength={2000}
          minLength={4}
          required
        />
        <small className="char-count">{description.length}/2000</small>
      </label>
      <CharacterPicker value={characters} onChange={setCharacters} label="活动角色（可多选）" />
      <div className="form-grid-two">
        <label className="field">
          <span>纬度（可选）</span>
          <input
            value={lat}
            onChange={(event) => setLat(event.target.value)}
            inputMode="decimal"
            placeholder="31.1854"
          />
        </label>
        <label className="field">
          <span>经度（可选）</span>
          <input
            value={lng}
            onChange={(event) => setLng(event.target.value)}
            inputMode="decimal"
            placeholder="121.4628"
          />
        </label>
      </div>
      {category === 'fan' && (
        <>
          <div className="form-grid-two">
            <label className="field">
              <span>活动群名称（可选）</span>
              <input
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                maxLength={40}
                placeholder="例如：上海观测会群"
              />
            </label>
            <label className="field">
              <span>活动群号（可选）</span>
              <input
                value={groupNumber}
                onChange={(event) => setGroupNumber(event.target.value)}
                inputMode="numeric"
                maxLength={12}
                placeholder="5–12 位数字"
              />
            </label>
          </div>
          <label className="field">
            <span>QQ 群分享链接（可选）</span>
            <input
              type="text"
              value={groupLink}
              onChange={(event) => setGroupLink(event.target.value)}
              maxLength={500}
              placeholder="https://qm.qq.com/q/..."
            />
          </label>
        </>
      )}
    </SheetShell>
  )
}

export function NewsPublishSheet({
  onClose,
  onSubmitted,
}: {
  onClose: () => void
  onSubmitted: (message: string) => void
}) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('资讯')
  const [excerpt, setExcerpt] = useState('')
  const [body, setBody] = useState('')
  const [source, setSource] = useState('联合观测站')
  const [characters, setCharacters] = useState<string[]>([])
  const [cover, setCover] = useState<string[]>([])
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
      await apiRequest('/api/v1/admin/news', {
        method: 'POST',
        body: JSON.stringify({
          section: 'activity',
          category: category.trim() || '资讯',
          title: title.trim(),
          excerpt: excerpt.trim(),
          body: body.trim(),
          source: source.trim() || '联合观测站',
          official: true,
          pinned: false,
          characters,
          coverUrl: cover[0] ?? '',
          images: [],
        }),
      })
      onSubmitted('资讯已发布。')
    } catch (publishError) {
      if (publishError instanceof ApiError) {
        if (publishError.status === 401) setError('请先登录后再发布资讯。')
        else if (publishError.status === 403) setError('你没有发布资讯的权限。')
        else if (publishError.code === 'invalid_input') setError('请检查填写内容。')
        else setError('资讯没有发布成功，请稍后再试。')
      } else {
        setError('资讯没有发布成功，请稍后再试。')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetShell
      eyebrow="OFFICIAL NEWS"
      title="发布资讯"
      intro="有权限的用户可直接发布资讯，无需二次审核。"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel="发布资讯"
    >
      <label className="field">
        <span>标题</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          minLength={4}
          required
        />
      </label>
      <div className="form-grid-two">
        <label className="field">
          <span>分类</span>
          <input value={category} onChange={(event) => setCategory(event.target.value)} maxLength={40} />
        </label>
        <label className="field">
          <span>来源</span>
          <input value={source} onChange={(event) => setSource(event.target.value)} maxLength={120} />
        </label>
      </div>
      <ImageUploadField
        value={cover}
        onChange={setCover}
        max={1}
        label="资讯封面"
        buttonText="上传封面"
      />
      <label className="field">
        <span>摘要（可选）</span>
        <textarea
          value={excerpt}
          onChange={(event) => setExcerpt(event.target.value)}
          rows={2}
          maxLength={300}
        />
      </label>
      <label className="field">
        <span>正文</span>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={7}
          maxLength={20000}
          required
        />
      </label>
      <CharacterPicker value={characters} onChange={setCharacters} label="相关角色（可多选）" />
    </SheetShell>
  )
}
