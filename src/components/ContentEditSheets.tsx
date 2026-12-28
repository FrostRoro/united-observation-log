import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CharacterPicker } from './CharacterPicker'
import { Icon } from './Icon'
import { PLACE_SEARCH_HINT, PlaceSearch } from './PlaceSearch'
import { ApiError, apiRequest } from '../lib/api'
import type { EventItem, MomentProtagonist, NewsDetail } from '../types'

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return '请先登录后再修改。'
    if (error.status === 403) return '你没有权限修改这条内容。'
    if (error.status === 404) return '这条内容已经不存在。'
    if (error.code === 'invalid_input') return '请检查填写内容。'
  }
  return '修改没有保存成功，请稍后再试。'
}

function EditSheetShell({
  title,
  onClose,
  onSubmit,
  busy,
  error,
  children,
}: {
  title: string
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  busy: boolean
  error: string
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
            <p className="page-eyebrow">EDIT CONTENT</p>
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <Icon name="close" size={17} />
          </button>
        </header>
        <form className="sheet-form" onSubmit={onSubmit}>
          {children}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? '正在保存…' : '保存修改'}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  )
}

function initialCharacters(tag?: string): string[] {
  return tag && tag !== '综合' ? [tag] : []
}

export function EventEditSheet({
  event,
  onClose,
  onSaved,
}: {
  event: EventItem
  onClose: () => void
  onSaved: () => void
}) {
  const [title, setTitle] = useState(event.title)
  const [category, setCategory] = useState(event.category)
  const [mode, setMode] = useState(event.mode)
  const [eventDate, setEventDate] = useState(event.event_date)
  const [startTime, setStartTime] = useState(event.start_time)
  const [endTime, setEndTime] = useState(event.end_time)
  const [city, setCity] = useState(event.city ?? '')
  const [venue, setVenue] = useState(event.venue ?? '')
  const [lat, setLat] = useState(
    typeof event.lat === 'number' && Number.isFinite(event.lat) ? String(event.lat) : '',
  )
  const [lng, setLng] = useState(
    typeof event.lng === 'number' && Number.isFinite(event.lng) ? String(event.lng) : '',
  )
  const [host, setHost] = useState(event.host)
  const [description, setDescription] = useState(event.description ?? '')
  const [characters, setCharacters] = useState<string[]>(
    initialCharacters(event.character_tag),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/api/v1/events/${encodeURIComponent(event.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          category,
          mode,
          eventDate,
          startTime,
          endTime,
          city,
          venue,
          lat: lat.trim() === '' ? undefined : Number(lat),
          lng: lng.trim() === '' ? undefined : Number(lng),
          host,
          description,
          characters,
        }),
      })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <EditSheetShell title="修改活动" onClose={onClose} onSubmit={submit} busy={busy} error={error}>
      <label className="field">
        <span>标题</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <div className="edit-field-row">
        <label className="field">
          <span>类型</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as EventItem['category'])}>
            <option value="official">官方</option>
            <option value="fan">同人</option>
          </select>
        </label>
        <label className="field">
          <span>形式</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as EventItem['mode'])}>
            <option value="offline">线下</option>
            <option value="online">线上</option>
          </select>
        </label>
      </div>
      <div className="edit-field-row">
        <label className="field">
          <span>日期</span>
          <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
        </label>
        <label className="field">
          <span>开始时间</span>
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        </label>
        <label className="field">
          <span>结束时间</span>
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </label>
      </div>
      <div className="edit-location-search">
        <PlaceSearch
          placeholder="搜索地点，自动填入场地和经纬度"
          onSelect={(place) => {
            setVenue(place.name)
            setLat(String(place.lat))
            setLng(String(place.lng))
          }}
        />
        <p className="place-search-hint">
          {PLACE_SEARCH_HINT}搜索结果会自动填入场地和经纬度，城市可继续手动修改。
        </p>
      </div>
      <div className="edit-field-row">
        <label className="field">
          <span>城市</span>
          <input value={city} onChange={(e) => setCity(e.target.value)} />
        </label>
        <label className="field">
          <span>场地</span>
          <input value={venue} onChange={(e) => setVenue(e.target.value)} />
        </label>
      </div>
      <div className="edit-field-row">
        <label className="field">
          <span>纬度</span>
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            inputMode="decimal"
            placeholder="31.1854"
          />
        </label>
        <label className="field">
          <span>经度</span>
          <input
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            inputMode="decimal"
            placeholder="121.4628"
          />
        </label>
      </div>
      <label className="field">
        <span>主办方</span>
        <input value={host} onChange={(e) => setHost(e.target.value)} />
      </label>
      <label className="field">
        <span>活动说明</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={5}
          maxLength={5000}
        />
      </label>
      <CharacterPicker value={characters} onChange={setCharacters} label="活动角色（可多选）" />
    </EditSheetShell>
  )
}

export function NewsEditSheet({
  news,
  onClose,
  onSaved,
}: {
  news: NewsDetail
  onClose: () => void
  onSaved: () => void
}) {
  const [section, setSection] = useState(news.section)
  const [category, setCategory] = useState(news.category)
  const [title, setTitle] = useState(news.title)
  const [excerpt, setExcerpt] = useState(news.excerpt)
  const [body, setBody] = useState(news.body)
  const [source, setSource] = useState(news.source)
  const [characters, setCharacters] = useState<string[]>(
    initialCharacters(news.character_tag),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/api/v1/news/${encodeURIComponent(news.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          section,
          category,
          title,
          excerpt,
          body,
          source,
          characters,
        }),
      })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <EditSheetShell title="修改资讯" onClose={onClose} onSubmit={submit} busy={busy} error={error}>
      <div className="edit-field-row">
        <label className="field">
          <span>栏目</span>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value as NewsDetail['section'])}
          >
            <option value="activity">官方动态</option>
            <option value="community">社区动态</option>
          </select>
        </label>
        <label className="field">
          <span>分类</span>
          <input value={category} onChange={(e) => setCategory(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>标题</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <label className="field">
        <span>摘要</span>
        <textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} rows={2} maxLength={300} />
      </label>
      <label className="field">
        <span>正文</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} maxLength={20000} />
      </label>
      <label className="field">
        <span>来源</span>
        <input value={source} onChange={(e) => setSource(e.target.value)} />
      </label>
      <CharacterPicker value={characters} onChange={setCharacters} label="角色标签（可多选）" />
    </EditSheetShell>
  )
}

export function MomentEditSheet({
  momentId,
  initialTitle,
  initialDetail,
  initialTag,
  initialProtagonists = [],
  onClose,
  onSaved,
}: {
  momentId: string
  initialTitle: string
  initialDetail: string
  initialTag: string
  initialProtagonists?: MomentProtagonist[]
  onClose: () => void
  onSaved: () => void
}) {
  const [title, setTitle] = useState(initialTitle)
  const [detail, setDetail] = useState(initialDetail)
  const [tag, setTag] = useState(initialTag === '感动' ? '感动' : '难绷')
  const [protagonists, setProtagonists] = useState<
    Array<{ userId: string | null; uid: string; displayName: string }>
  >(
    initialProtagonists.map((item) => ({
      userId: item.userId,
      uid: item.uid ?? '',
      displayName: item.displayName,
    })),
  )
  const [protagonistName, setProtagonistName] = useState('')
  const [protagonistError, setProtagonistError] = useState('')
  const [userQuery, setUserQuery] = useState('')
  const [userResults, setUserResults] = useState<Array<{ uid: string; displayName: string }>>([])
  const [userSearched, setUserSearched] = useState(false)
  const [userSearchBusy, setUserSearchBusy] = useState(false)
  const [userSearchError, setUserSearchError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
    if (protagonists.length >= 10 && !protagonists.some((item) => item.userId === userId)) {
      setProtagonistError('神人最多添加 10 位。')
      return
    }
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
    if (
      protagonists.length >= 10 &&
      !protagonists.some((item) => !item.userId && item.displayName === value)
    ) {
      setProtagonistError('神人最多添加 10 位。')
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

  const renameProtagonist = (index: number, value: string) => {
    setProtagonists((current) =>
      current.map((item, currentIndex) =>
        currentIndex === index ? { userId: null, uid: '', displayName: value } : item,
      ),
    )
  }

  const removeProtagonist = (index: number) => {
    setProtagonists((current) => current.filter((_, currentIndex) => currentIndex !== index))
  }

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    if (
      protagonists.some(
        (item) =>
          !item.userId &&
          (item.displayName.trim().length === 0 ||
            Array.from(item.displayName.trim()).length > 20),
      )
    ) {
      setError('神人名称需要 1 到 20 个字符。')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/api/v1/hall/${encodeURIComponent(momentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          detail,
          tag,
          protagonists: protagonists.map((item) =>
            item.userId ? { userId: item.userId } : { name: item.displayName.trim() },
          ),
        }),
      })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <EditSheetShell title="修改神人事件" onClose={onClose} onSubmit={submit} busy={busy} error={error}>
      <label className="field">
        <span>标题</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <label className="field">
        <span>事件详情</span>
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          rows={10}
          maxLength={10000}
        />
      </label>
      <label className="field">
        <span>标签</span>
        <select value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="难绷">难绷</option>
          <option value="感动">感动</option>
        </select>
      </label>

      <div className="field protagonist-field">
        <span>神人（可修改名称、移除或添加，最多 10 位）</span>
        {protagonists.length > 0 && (
          <div className="protagonist-list">
            {protagonists.map((item, index) => (
              <div className="protagonist-selected" key={`${item.userId ?? 'name'}-${index}`}>
                <input
                  className="protagonist-name-input"
                  value={item.displayName}
                  onChange={(event) => renameProtagonist(index, event.target.value)}
                  maxLength={20}
                  aria-label={`神人 ${index + 1} 名称`}
                />
                {item.userId && <small>{item.uid}</small>}
                <button type="button" onClick={() => removeProtagonist(index)}>
                  移除
                </button>
              </div>
            ))}
          </div>
        )}
        <p className="protagonist-hint">修改已关联账号的神人名称会解除账号关联，转为自定义名称。</p>
        <div className="protagonist-search-row">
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
          <button type="button" className="secondary-button" onClick={addProtagonistName}>
            添加
          </button>
        </div>
        {protagonistError && <p className="form-error">{protagonistError}</p>}
      </div>
    </EditSheetShell>
  )
}
