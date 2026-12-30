import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import '../App.css'
import './admin.css'
import { CharacterPicker } from '../components/CharacterPicker'
import { Icon } from '../components/Icon'
import { TurnstileField } from '../components/TurnstileField'
import { ImageUploadField } from '../components/ImageUploadField'
import { PLACE_SEARCH_HINT, PlaceSearch } from '../components/PlaceSearch'
import { ApiError, apiRequest, errorCode } from '../lib/api'
import { APP_VERSION } from '../lib/version'
import { useCollection } from '../lib/useCollection'
import { useTheme } from '../lib/useTheme'
import type {
  AdminEventItem,
  AdminOverviewCounts,
  AdminTraffic,
  AdminUserItem,
  EventSubmissionItem,
  MomentSubmissionItem,
  NewsSubmissionItem,
  User,
} from '../types'

type AdminSection = 'overview' | 'review' | 'accounts' | 'users'

const sections: Array<{ key: AdminSection; label: string }> = [
  { key: 'overview', label: '概览' },
  { key: 'review', label: '审核' },
  { key: 'accounts', label: '抓取账号' },
  { key: 'users', label: '用户' },
]

interface XAccountItem {
  username: string
  displayName: string
  enabled: boolean
  createdAt?: string
  updatedAt?: string
}

interface IngestItem {
  id: string
  kind: 'news' | 'event'
  source_name: string
  source_url: string
  title: string
  summary: string
  body: string
  original_title: string
  published_at: string | null
  category: string | null
  character_tag: string
  payload: string
}

const errorText = (code: string): string => {
  switch (code) {
    case 'invalid_credentials':
      return '邮箱或密码不正确'
    case 'turnstile_required':
      return '请先完成人机验证'
    case 'turnstile_failed':
      return '人机验证未通过，请重试'
    case 'turnstile_unavailable':
      return '人机验证暂不可用，请稍后再试'
    case 'forbidden':
      return '此账号没有管理权限'
    case 'invalid_input':
      return '请检查填写内容'
    case 'invalid_ingest_payload':
      return '抓取内容字段不完整，无法发布'
    case 'already_reviewed':
      return '这条内容已经审核过'
    case 'already_exists':
      return '这个账号已经在抓取列表中'
    case 'not_found':
      return '记录不存在'
    case 'network_error':
      return '网络异常，请稍后再试'
    default:
      return '操作失败，请稍后再试'
  }
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

function AdminLogin({
  onLogin,
  theme,
  onToggleTheme,
}: {
  onLogin: (user: User) => void
  theme: 'dark' | 'light'
  onToggleTheme: (origin?: { x: number; y: number }) => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null | undefined>(undefined)
  const turnstileRef = useRef<TurnstileInstance | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{
      ok: boolean
      turnstileEnabled?: boolean
      turnstileSiteKey?: string | null
    }>('/api/v1/auth/config')
      .then((payload) => {
        if (cancelled) return
        setTurnstileSiteKey(
          payload.turnstileEnabled && payload.turnstileSiteKey ? payload.turnstileSiteKey : null,
        )
      })
      .catch(() => {
        if (!cancelled) setTurnstileSiteKey(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (turnstileSiteKey === null) {
      setError(errorText('turnstile_unavailable'))
      return
    }
    if (!turnstileToken) {
      setError(errorText('turnstile_required'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const payload = await apiRequest<{ ok: boolean; user: User }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, turnstileToken }),
      })
      onLogin(payload.user)
    } catch (err) {
      setError(errorText(errorCode(err)))
      setTurnstileToken('')
      turnstileRef.current?.reset()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-gate">
      <header className="admin-gate-top">
        <div className="admin-brand">
          <span className="admin-mark" aria-hidden="true">
            <img className="admin-logo" src="/logo-mark.png" alt="" />
          </span>
          <div>
            <span className="admin-kicker">UNITED OBSERVATION LOG · {APP_VERSION}</span>
            <strong>管理后台</strong>
          </div>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={(event) => onToggleTheme({ x: event.clientX, y: event.clientY })}
          aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
        </button>
      </header>

      <form className="admin-login-card" onSubmit={submit}>
        <div className="admin-login-title">
          <Icon name="shield" size={24} />
          <h1>管理员登录</h1>
        </div>
        <label className="field">
          <span>邮箱</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>密码</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <TurnstileField
          ref={turnstileRef}
          siteKey={turnstileSiteKey}
          action="login"
          theme={theme}
          onToken={setTurnstileToken}
        />
        {error && <p className="form-error">{error}</p>}
        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? '请稍候…' : '登录'}
        </button>
      </form>
    </div>
  )
}

function AdminOverview() {
  const [counts, setCounts] = useState<AdminOverviewCounts | null>(null)
  const [traffic, setTraffic] = useState<AdminTraffic | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; counts: AdminOverviewCounts; traffic: AdminTraffic }>(
      '/api/v1/admin/overview',
    )
      .then((payload) => {
        if (!cancelled) {
          setCounts(payload.counts)
          setTraffic(payload.traffic)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(errorCode(err)))
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (error) return <p className="admin-message admin-message--error">{error}</p>
  if (!counts) return <p className="admin-message">正在读取…</p>

  const cards = [
    { key: 'events', label: '活动', total: counts.events, pending: counts.pendingEvents },
    { key: 'news', label: '资讯', total: counts.news, pending: counts.pendingNews },
    { key: 'moments', label: '神人榜', total: counts.moments, pending: counts.pendingMoments },
  ]
  const peakViews = Math.max(0, ...(traffic?.days ?? []).map((day) => day.views))
  const maxViews = Math.max(1, peakViews)

  return (
    <>
      <div className="admin-overview">
        {cards.map((card) => (
          <div className="admin-stat" key={card.key}>
            <span>{card.label}</span>
            <strong>
              {card.total}/{card.pending}
            </strong>
            <small>待审</small>
          </div>
        ))}
        <div className="admin-stat">
          <span>用户</span>
          <strong>{counts.users}</strong>
        </div>
      </div>

      {traffic && (
        <section className="admin-traffic" aria-label="访问统计">
          <div className="admin-section-head">
            <div>
              <h2>访问统计</h2>
              <p>按北京时间统计，今日数据实时更新</p>
            </div>
            <span className="admin-traffic-date">{traffic.today.date}</span>
          </div>

          <div className="admin-traffic-cards">
            <div className="admin-stat admin-stat--traffic">
              <span>今日访问量</span>
              <strong>{traffic.today.views}</strong>
              <small>页面访问</small>
            </div>
            <div className="admin-stat admin-stat--traffic">
              <span>今日访客</span>
              <strong>{traffic.today.visitors}</strong>
              <small>独立访客</small>
            </div>
            <div className="admin-stat admin-stat--traffic">
              <span>累计访问量</span>
              <strong>{traffic.total.views}</strong>
              <small>累计访客 {traffic.total.visitors}</small>
            </div>
          </div>

          <div className="admin-traffic-chart">
            <div className="admin-traffic-chart-head">
              <strong>近 7 日访问量</strong>
              <span>最高 {peakViews}</span>
            </div>
            <div className="admin-traffic-bars">
              {traffic.days.map((day) => {
                const height = day.views > 0 ? Math.max(6, (day.views / maxViews) * 100) : 0
                return (
                  <div
                    className="admin-traffic-day"
                    key={day.date}
                    title={`${day.date}：${day.views} 次访问，${day.visitors} 位访客`}
                  >
                    <span className="admin-traffic-value">{day.views}</span>
                    <div className="admin-traffic-track">
                      <span
                        className="admin-traffic-bar"
                        style={{ height: `${height}%` }}
                      />
                    </div>
                    <span className="admin-traffic-label">{day.date.slice(5)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </section>
      )}
    </>
  )
}

interface EventFormState {
  title: string
  category: 'official' | 'fan'
  mode: 'online' | 'offline'
  city: string
  venue: string
  lat: string
  lng: string
  eventDate: string
  startTime: string
  endTime: string
  host: string
  description: string
  characters: string[]
  coverUrl: string
}

const emptyEvent: EventFormState = {
  title: '',
  category: 'official',
  mode: 'offline',
  city: '',
  venue: '',
  lat: '',
  lng: '',
  eventDate: '',
  startTime: '',
  endTime: '',
  host: '',
  description: '',
  characters: [],
  coverUrl: '',
}

export function EventsSection() {
  const [version, setVersion] = useState(0)
  const { status, items } = useCollection<AdminEventItem>('/api/v1/admin/events', version)
  const [form, setForm] = useState<EventFormState>(emptyEvent)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const update = <K extends keyof EventFormState>(key: K, value: EventFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/admin/events', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          lat: form.lat.trim() === '' ? undefined : Number(form.lat),
          lng: form.lng.trim() === '' ? undefined : Number(form.lng),
        }),
      })
      setForm(emptyEvent)
      setVersion((current) => current + 1)
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-section">
      <form className="admin-form" onSubmit={submit}>
        <div className="admin-form-head">
          <h2>录入活动</h2>
          <button className="admin-small-button" type="submit" disabled={busy}>
            <Icon name="plus" size={15} />
            {busy ? '保存中…' : '保存活动'}
          </button>
        </div>
        <div className="admin-grid">
          <label className="field admin-field-wide">
            <span>标题</span>
            <input
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              required
            />
          </label>
          <div className="admin-field-wide">
            <ImageUploadField
              value={form.coverUrl ? [form.coverUrl] : []}
              onChange={(next) => update('coverUrl', next[0] ?? '')}
              max={1}
              label="活动封面"
              buttonText="上传封面"
              hint="上传后可裁剪 16:9 封面。"
              crop
            />
          </div>
          <label className="field">
            <span>类型</span>
            <select
              value={form.category}
              onChange={(event) => update('category', event.target.value as EventFormState['category'])}
            >
              <option value="official">官方</option>
              <option value="fan">同人</option>
            </select>
          </label>
          <label className="field">
            <span>形式</span>
            <select
              value={form.mode}
              onChange={(event) => update('mode', event.target.value as EventFormState['mode'])}
            >
              <option value="offline">线下</option>
              <option value="online">线上</option>
            </select>
          </label>
          <label className="field">
            <span>日期</span>
            <input
              type="date"
              value={form.eventDate}
              onChange={(event) => update('eventDate', event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>开始时间</span>
            <input
              type="time"
              value={form.startTime}
              onChange={(event) => update('startTime', event.target.value)}
            />
          </label>
          <label className="field">
            <span>结束时间</span>
            <input
              type="time"
              value={form.endTime}
              onChange={(event) => update('endTime', event.target.value)}
            />
          </label>
          <label className="field">
            <span>城市</span>
            <input value={form.city} onChange={(event) => update('city', event.target.value)} />
          </label>
          <label className="field">
            <span>场地</span>
            <input value={form.venue} onChange={(event) => update('venue', event.target.value)} />
          </label>
          <label className="field">
            <span>主办方</span>
            <input value={form.host} onChange={(event) => update('host', event.target.value)} />
          </label>
          <label className="field">
            <span>纬度</span>
            <input
              type="number"
              step="any"
              value={form.lat}
              onChange={(event) => update('lat', event.target.value)}
              placeholder="31.2304"
            />
          </label>
          <label className="field">
            <span>经度</span>
            <input
              type="number"
              step="any"
              value={form.lng}
              onChange={(event) => update('lng', event.target.value)}
              placeholder="121.4737"
            />
          </label>
          <label className="field admin-field-wide">
            <span>描述</span>
            <textarea
              rows={4}
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
            />
          </label>
        </div>
        <CharacterPicker
          value={form.characters}
          onChange={(next) => update('characters', next)}
          label="活动角色（可多选）"
        />
        {error && <p className="form-error">{error}</p>}
      </form>

      {status === 'ready' && items.length > 0 && <EventLocationsManager events={items} />}
      {status === 'ready' && items.length > 0 && (
        <EventGroupManager events={items.filter((item) => item.category === 'fan')} />
      )}
    </div>
  )
}

interface LocationRow {
  key: string
  name: string
  lat: string
  lng: string
  isPrimary: boolean
}

interface AdminLocationResponse {
  id: string
  name: string
  lat: number
  lng: number
  sortOrder: number
  isPrimary: number | boolean
}

function EventLocationsManager({ events }: { events: AdminEventItem[] }) {
  const [eventId, setEventId] = useState('')
  const currentEventId = eventId || events[0]?.id || ''
  const [rows, setRows] = useState<LocationRow[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!currentEventId) return
    let cancelled = false
    apiRequest<{ ok: boolean; locations: AdminLocationResponse[] }>(
      `/api/v1/admin/events/${encodeURIComponent(currentEventId)}/locations`,
    )
      .then((payload) => {
        if (cancelled) return
        setRows(
          (payload.locations ?? []).map((location) => ({
            key: location.id,
            name: location.name,
            lat: String(location.lat),
            lng: String(location.lng),
            isPrimary: Boolean(location.isPrimary),
          })),
        )
        setError('')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setRows([])
        setError(errorText(errorCode(err)))
      })
    return () => {
      cancelled = true
    }
  }, [currentEventId])

  const selectEvent = (nextId: string) => {
    setEventId(nextId)
    setRows(null)
    setError('')
    setNotice('')
  }

  const addRow = () => {
    setRows((current) => {
      const list = current ?? []
      return [
        ...list,
        {
          key: `new-${crypto.randomUUID()}`,
          name: '',
          lat: '',
          lng: '',
          isPrimary: list.length === 0,
        },
      ]
    })
  }

  const updateRow = (key: string, patch: Partial<LocationRow>) => {
    setRows((current) =>
      (current ?? []).map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  const makePrimary = (key: string) => {
    setRows((current) =>
      (current ?? []).map((row) => ({ ...row, isPrimary: row.key === key })),
    )
  }

  const removeRow = (key: string) => {
    setRows((current) => {
      const next = (current ?? []).filter((row) => row.key !== key)
      if (next.length > 0 && !next.some((row) => row.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true }
      }
      return next
    })
  }

  const save = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    if (!rows || rows.length === 0) {
      setError('请至少添加一个打卡点。')
      return
    }
    const parsed = rows.map((row) => ({
      name: row.name.trim(),
      lat: Number(row.lat),
      lng: Number(row.lng),
      isPrimary: row.isPrimary,
    }))
    if (
      parsed.some(
        (row) =>
          !row.name ||
          !Number.isFinite(row.lat) ||
          !Number.isFinite(row.lng) ||
          row.lat < -90 ||
          row.lat > 90 ||
          row.lng < -180 ||
          row.lng > 180,
      )
    ) {
      setError('请填写完整的名称和有效经纬度。')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const payload = await apiRequest<{ ok: boolean; locations: AdminLocationResponse[] }>(
        `/api/v1/admin/events/${encodeURIComponent(currentEventId)}/locations`,
        { method: 'PUT', body: JSON.stringify({ locations: parsed }) },
      )
      setRows(
        (payload.locations ?? []).map((location) => ({
          key: location.id,
          name: location.name,
          lat: String(location.lat),
          lng: String(location.lng),
          isPrimary: Boolean(location.isPrimary),
        })),
      )
      setNotice('点位已保存。')
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-form location-manager" onSubmit={save}>
      <div className="admin-form-head">
        <div>
          <h2>活动点位</h2>
          <p className="location-manager-hint">WGS84 经纬度；大地图只显示主位置，详情页显示全部点位和路线。</p>
        </div>
        <button className="admin-small-button" type="submit" disabled={busy || rows === null}>
          <Icon name="check" size={15} />
          {busy ? '保存中…' : '保存点位'}
        </button>
      </div>

      <label className="field">
        <span>选择活动</span>
        <select value={currentEventId} onChange={(event) => selectEvent(event.target.value)}>
          {events.map((item) => (
            <option value={item.id} key={item.id}>
              {item.event_date} · {item.title}
            </option>
          ))}
        </select>
      </label>

      {rows === null ? (
        <p className="admin-message">正在读取点位…</p>
      ) : (
        <div className="location-rows">
          {rows.map((row, index) => (
            <div className="location-row" key={row.key}>
              <div className="location-row-head">
                <strong>点位 {index + 1}</strong>
                <label className="location-primary">
                  <input
                    type="radio"
                    name="admin-primary-location"
                    checked={row.isPrimary}
                    onChange={() => makePrimary(row.key)}
                  />
                  主位置
                </label>
                <button
                  type="button"
                  className="admin-small-button location-remove"
                  onClick={() => removeRow(row.key)}
                >
                  删除
                </button>
              </div>
              <div className="admin-grid location-fields">
                <label className="field admin-field-wide">
                  <span>名称</span>
                  <input
                    value={row.name}
                    onChange={(event) => updateRow(row.key, { name: event.target.value })}
                    placeholder="例如：徐汇滨江集合点"
                  />
                </label>
                <label className="field">
                  <span>纬度</span>
                  <input
                    value={row.lat}
                    onChange={(event) => updateRow(row.key, { lat: event.target.value })}
                    placeholder="31.1854"
                    inputMode="decimal"
                  />
                </label>
                <label className="field">
                  <span>经度</span>
                  <input
                    value={row.lng}
                    onChange={(event) => updateRow(row.key, { lng: event.target.value })}
                    placeholder="121.4628"
                    inputMode="decimal"
                  />
                </label>
              </div>
              <div className="location-search">
                <PlaceSearch
                  placeholder="搜索地点，自动填入名称和经纬度"
                  onSelect={(place) => {
                    updateRow(row.key, {
                      name: place.name,
                      lat: String(place.lat),
                      lng: String(place.lng),
                    })
                  }}
                />
                <p className="place-search-hint">{PLACE_SEARCH_HINT}</p>
              </div>
            </div>
          ))}
          <button type="button" className="admin-small-button location-add" onClick={addRow}>
            <Icon name="plus" size={15} />
            添加点位
          </button>
        </div>
      )}

      {notice && <p className="form-success">{notice}</p>}
      {error && <p className="form-error">{error}</p>}
    </form>
  )
}

function EventGroupManager({ events }: { events: AdminEventItem[] }) {
  const [eventId, setEventId] = useState('')
  const currentEventId = eventId || events[0]?.id || ''
  const [groupName, setGroupName] = useState('')
  const [groupNumber, setGroupNumber] = useState('')
  const [groupLink, setGroupLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!currentEventId) return
    let cancelled = false
    apiRequest<{
      ok: boolean
      groupName: string
      groupNumber: string
      groupLink: string
    }>(`/api/v1/admin/events/${encodeURIComponent(currentEventId)}/group`)
      .then((payload) => {
        if (cancelled) return
        setGroupName(payload.groupName ?? '')
        setGroupNumber(payload.groupNumber ?? '')
        setGroupLink(payload.groupLink ?? '')
        setError('')
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(errorCode(err)))
      })
    return () => {
      cancelled = true
    }
  }, [currentEventId])

  if (events.length === 0) return null

  const save = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const payload = await apiRequest<{
        ok: boolean
        groupName: string
        groupNumber: string
        groupLink: string
      }>(`/api/v1/admin/events/${encodeURIComponent(currentEventId)}/group`, {
        method: 'PUT',
        body: JSON.stringify({ groupName, groupNumber, groupLink }),
      })
      setGroupName(payload.groupName)
      setGroupNumber(payload.groupNumber)
      setGroupLink(payload.groupLink)
      setNotice('活动群已保存。')
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="admin-form location-manager" onSubmit={save}>
      <div className="admin-form-head">
        <div>
          <h2>同人活动群</h2>
          <p className="location-manager-hint">
            仅同人活动显示群卡片；分享链接支持 https:// 或 mqqapi://，用于导向 QQ 群。
          </p>
        </div>
        <button className="admin-small-button" type="submit" disabled={busy}>
          <Icon name="check" size={15} />
          {busy ? '保存中…' : '保存活动群'}
        </button>
      </div>

      <label className="field">
        <span>选择同人活动</span>
        <select
          value={currentEventId}
          onChange={(event) => {
            setEventId(event.target.value)
            setError('')
            setNotice('')
          }}
        >
          {events.map((item) => (
            <option value={item.id} key={item.id}>
              {item.event_date} · {item.title}
            </option>
          ))}
        </select>
      </label>

      <div className="admin-grid">
        <label className="field">
          <span>群名称</span>
          <input
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            maxLength={40}
            placeholder="例如：上海观测会活动群"
          />
        </label>
        <label className="field">
          <span>群号</span>
          <input
            value={groupNumber}
            onChange={(event) => setGroupNumber(event.target.value)}
            inputMode="numeric"
            maxLength={12}
            placeholder="5–12 位数字"
          />
        </label>
        <label className="field admin-field-wide">
          <span>QQ 群分享链接</span>
          <input
            value={groupLink}
            onChange={(event) => setGroupLink(event.target.value)}
            maxLength={500}
            placeholder="https://qm.qq.com/q/..."
          />
        </label>
      </div>

      {notice && <p className="form-success">{notice}</p>}
      {error && <p className="form-error">{error}</p>}
    </form>
  )
}

interface NewsFormState {
  section: 'activity' | 'community'
  category: string
  title: string
  excerpt: string
  body: string
  source: string
  official: boolean
  pinned: boolean
  characters: string[]
  coverUrl: string
}

const emptyNews: NewsFormState = {
  section: 'activity',
  category: '资讯',
  title: '',
  excerpt: '',
  body: '',
  source: '联合观测站',
  official: false,
  pinned: false,
  characters: [],
  coverUrl: '',
}

export function NewsSection() {
  const [form, setForm] = useState<NewsFormState>(emptyNews)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const update = <K extends keyof NewsFormState>(key: K, value: NewsFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/admin/news', {
        method: 'POST',
        body: JSON.stringify(form),
      })
      setForm(emptyNews)
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-section">
      <form className="admin-form" onSubmit={submit}>
        <div className="admin-form-head">
          <h2>录入资讯</h2>
          <button className="admin-small-button" type="submit" disabled={busy}>
            <Icon name="plus" size={15} />
            {busy ? '保存中…' : '保存资讯'}
          </button>
        </div>
        <div className="admin-grid">
          <label className="field">
            <span>栏目</span>
            <select
              value={form.section}
              onChange={(event) => update('section', event.target.value as NewsFormState['section'])}
            >
              <option value="activity">官方动态</option>
              <option value="community">社区动态</option>
            </select>
          </label>
          <label className="field">
            <span>分类</span>
            <input value={form.category} onChange={(event) => update('category', event.target.value)} />
          </label>
          <label className="field admin-field-wide">
            <span>标题</span>
            <input
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              required
            />
          </label>
          <div className="admin-field-wide">
            <ImageUploadField
              value={form.coverUrl ? [form.coverUrl] : []}
              onChange={(next) => update('coverUrl', next[0] ?? '')}
              max={1}
              label="资讯封面"
              buttonText="上传封面"
            />
          </div>
          <label className="field admin-field-wide">
            <span>摘要</span>
            <input value={form.excerpt} onChange={(event) => update('excerpt', event.target.value)} />
          </label>
          <label className="field admin-field-wide">
            <span>正文</span>
            <textarea
              rows={6}
              value={form.body}
              onChange={(event) => update('body', event.target.value)}
            />
          </label>
          <label className="field">
            <span>来源</span>
            <input value={form.source} onChange={(event) => update('source', event.target.value)} />
          </label>
          <div className="admin-checks">
            <label>
              <input
                type="checkbox"
                checked={form.official}
                onChange={(event) => update('official', event.target.checked)}
              />
              官方
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(event) => update('pinned', event.target.checked)}
              />
              置顶
            </label>
          </div>
        </div>
        <CharacterPicker
          value={form.characters}
          onChange={(next) => update('characters', next)}
          label="资讯角色（可多选）"
        />
        {error && <p className="form-error">{error}</p>}
      </form>
    </div>
  )
}

function protagonistNames(item: MomentSubmissionItem): string {
  try {
    const parsed = JSON.parse(item.protagonists || '[]')
    if (Array.isArray(parsed)) {
      const names = parsed
        .map((entry) => {
          const record = (entry ?? {}) as { userId?: unknown; name?: unknown }
          if (typeof record.name === 'string' && record.name) return record.name
          if (typeof record.userId === 'string' && record.userId) return `#${record.userId}`
          return ''
        })
        .filter(Boolean)
      if (names.length > 0) return names.join('、')
    }
  } catch {
    // fall through to the legacy single-protagonist fields
  }
  if (item.protagonist_user_id) {
    return `${item.protagonist_name || '观测者'}（#${item.protagonist_user_id}）`
  }
  return item.protagonist_name || '未设置'
}

function parseIngestPayload(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // ignore malformed payload
  }
  return {}
}

function ReviewSection() {
  const [ingest, setIngest] = useState<IngestItem[]>([])
  const [moment, setMoment] = useState<MomentSubmissionItem[]>([])
  const [news, setNews] = useState<NewsSubmissionItem[]>([])
  const [event, setEvent] = useState<EventSubmissionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    try {
      const [payload, ingestPayload] = await Promise.all([
        apiRequest<{
          ok: boolean
          moment: MomentSubmissionItem[]
          news: NewsSubmissionItem[]
          event: EventSubmissionItem[]
        }>('/api/v1/admin/submissions'),
        apiRequest<{ ok: boolean; items: IngestItem[] }>('/api/v1/admin/ingest'),
      ])
      setIngest(ingestPayload.items ?? [])
      setMoment(payload.moment ?? [])
      setNews(payload.news ?? [])
      setEvent(payload.event ?? [])
      setError('')
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      apiRequest<{
        ok: boolean
        moment: MomentSubmissionItem[]
        news: NewsSubmissionItem[]
        event: EventSubmissionItem[]
      }>('/api/v1/admin/submissions'),
      apiRequest<{ ok: boolean; items: IngestItem[] }>('/api/v1/admin/ingest'),
    ])
      .then(([payload, ingestPayload]) => {
        if (cancelled) return
        setIngest(ingestPayload.items ?? [])
        setMoment(payload.moment ?? [])
        setNews(payload.news ?? [])
        setEvent(payload.event ?? [])
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorText(errorCode(err)))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const review = async (kind: 'moment' | 'news' | 'event', id: string, action: 'approve' | 'reject') => {
    setBusy(`${kind}:${id}`)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/submissions/${kind}/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      })
      await load()
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy('')
    }
  }

  const reviewIngest = async (id: string, action: 'approve' | 'reject') => {
    setBusy(`ingest:${id}`)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/ingest/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      })
      await load()
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy('')
    }
  }

  if (loading) return <p className="admin-message">正在读取…</p>

  return (
    <div className="admin-section">
      {error && <p className="form-error">{error}</p>}
      <div className="admin-list-block">
        <h2>官网抓取</h2>
        {ingest.length === 0 && <p className="admin-message">暂无待审抓取</p>}
        {ingest.length > 0 && (
          <div className="admin-list">
            {ingest.map((item) => {
              const payload = parseIngestPayload(item.payload)
              const time = [payload.startTime, payload.endTime]
                .filter((value): value is string => typeof value === 'string' && value.length > 0)
                .join('–')
              return (
                <article className="admin-list-item admin-list-item--review" key={item.id}>
                  <div>
                    <h3>
                      <span className="chip">{item.kind === 'event' ? '活动' : '资讯'}</span>{' '}
                      {item.title}
                    </h3>
                    <p>
                      来源：
                      <a href={item.source_url} target="_blank" rel="noreferrer">
                        {item.source_name}
                      </a>
                      {item.published_at && ` · ${item.published_at.slice(0, 10)}`}
                    </p>
                    {item.kind === 'event' && (
                      <p>
                        {[
                          typeof payload.eventDate === 'string' ? payload.eventDate : '',
                          time,
                          typeof payload.city === 'string' ? payload.city : '',
                          typeof payload.venue === 'string' ? payload.venue : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    <p className="admin-review-body">{item.summary}</p>
                    <p>
                      原标题：{item.original_title}
                      {' · '}
                      <a href={item.source_url} target="_blank" rel="noreferrer">
                        查看原文
                      </a>
                    </p>
                  </div>
                  <div className="admin-review-actions">
                    <button
                      type="button"
                      className="admin-small-button"
                      onClick={() => void reviewIngest(item.id, 'approve')}
                      disabled={Boolean(busy)}
                    >
                      通过
                    </button>
                    <button
                      type="button"
                      className="admin-small-button admin-small-button--muted"
                      onClick={() => void reviewIngest(item.id, 'reject')}
                      disabled={Boolean(busy)}
                    >
                      忽略
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
      <div className="admin-list-block">
        <h2>活动投稿</h2>
        {event.length === 0 && <p className="admin-message">暂无待审活动</p>}
        {event.length > 0 && (
          <div className="admin-list">
            {event.map((item) => (
              <article className="admin-list-item admin-list-item--review" key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  <p>
                    {item.userName} · {item.category === 'official' ? '官方' : '同人'} ·{' '}
                    {item.mode === 'online' ? '线上' : '线下'} · {item.event_date} · 角色{' '}
                    {item.character_tag || '综合'}
                  </p>
                  <p>
                    {[item.city, item.venue].filter(Boolean).join(' · ') || '线上'}
                    {item.start_time && ` · ${item.start_time}${item.end_time ? `–${item.end_time}` : ''}`}
                  </p>
                  <p className="admin-review-body">{item.description}</p>
                  {item.cover_url && <img className="admin-review-image" src={item.cover_url} alt="" />}
                  {item.group_name && (
                    <p>
                      活动群：{item.group_name} · {item.group_number || '未填群号'}
                    </p>
                  )}
                </div>
                <div className="admin-review-actions">
                  <button
                    type="button"
                    className="admin-small-button"
                    onClick={() => review('event', item.id, 'approve')}
                    disabled={Boolean(busy)}
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    className="admin-small-button admin-small-button--muted"
                    onClick={() => review('event', item.id, 'reject')}
                    disabled={Boolean(busy)}
                  >
                    驳回
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="admin-list-block">
        <h2>神人榜投稿</h2>
        {moment.length === 0 && <p className="admin-message">暂无待审投稿</p>}
        {moment.length > 0 && (
          <div className="admin-list">
            {moment.map((item) => (
              <article className="admin-list-item admin-list-item--review" key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  <p>
                    {item.userName} · {item.eventTitle} · 神人 {protagonistNames(item)}
                  </p>
                  <p className="admin-review-body">{item.body}</p>
                  {item.image_url && <img className="admin-review-image" src={item.image_url} alt="" />}
                </div>
                <div className="admin-review-actions">
                  <button
                    type="button"
                    className="admin-small-button"
                    onClick={() => review('moment', item.id, 'approve')}
                    disabled={Boolean(busy)}
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    className="admin-small-button admin-small-button--muted"
                    onClick={() => review('moment', item.id, 'reject')}
                    disabled={Boolean(busy)}
                  >
                    驳回
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="admin-list-block">
        <h2>社区动态投稿</h2>
        {news.length === 0 && <p className="admin-message">暂无待审投稿</p>}
        {news.length > 0 && (
          <div className="admin-list">
            {news.map((item) => (
              <article className="admin-list-item admin-list-item--review" key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  <p>
                    {item.userName} · {item.category} · 角色 {item.character_tag || '综合'}
                  </p>
                  <p className="admin-review-body">{item.body}</p>
                  {item.cover_url && <img className="admin-review-image" src={item.cover_url} alt="" />}
                </div>
                <div className="admin-review-actions">
                  <button
                    type="button"
                    className="admin-small-button"
                    onClick={() => review('news', item.id, 'approve')}
                    disabled={Boolean(busy)}
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    className="admin-small-button admin-small-button--muted"
                    onClick={() => review('news', item.id, 'reject')}
                    disabled={Boolean(busy)}
                  >
                    驳回
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function UsersSection() {
  const [version, setVersion] = useState(0)
  const { status, items } = useCollection<AdminUserItem>('/api/v1/admin/users', version)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const updateRole = async (uid: string, role: AdminUserItem['role']) => {
    setBusy(uid)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/users/${encodeURIComponent(uid.replace(/^#/, ''))}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      })
      setVersion((current) => current + 1)
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="admin-section">
      <div className="admin-list-block">
        <h2>用户</h2>
        {error && <p className="form-error">{error}</p>}
        {status === 'loading' && <p className="admin-message">正在读取…</p>}
        {status === 'error' && <p className="admin-message admin-message--error">读取失败</p>}
        {status === 'ready' && items.length === 0 && <p className="admin-message">暂无用户</p>}
        {status === 'ready' && items.length > 0 && (
          <div className="admin-list">
            {items.map((item) => (
              <article className="admin-list-item" key={item.uid}>
                <div>
                  <h3>
                    {item.uid} · {item.displayName}
                  </h3>
                  <p>{item.email}</p>
                </div>
                <select
                  className="admin-role-select"
                  value={item.role}
                  disabled={busy === item.uid}
                  onChange={(event) => updateRole(item.uid, event.target.value as AdminUserItem['role'])}
                  aria-label={`修改 ${item.displayName} 的角色`}
                >
                  <option value="user">普通观测者</option>
                  <option value="moderator">协管员</option>
                  <option value="admin">管理员</option>
                </select>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function XAccountsSection() {
  const [items, setItems] = useState<XAccountItem[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    try {
      const payload = await apiRequest<{ ok: boolean; items: XAccountItem[] }>(
        '/api/v1/admin/x-accounts',
      )
      setItems(payload.items ?? [])
      setError('')
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; items: XAccountItem[] }>('/api/v1/admin/x-accounts')
      .then((payload) => {
        if (cancelled) return
        setItems(payload.items ?? [])
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(errorCode(err)))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = username.trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z0-9_]{1,15}$/.test(value)) {
      setError('请输入有效的 X 账号（字母、数字、下划线，最多 15 个字符）。')
      return
    }
    setBusy('add')
    setError('')
    try {
      await apiRequest('/api/v1/admin/x-accounts', {
        method: 'POST',
        body: JSON.stringify({ username: value, displayName: displayName.trim() }),
      })
      setUsername('')
      setDisplayName('')
      await load()
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy('')
    }
  }

  const toggle = async (item: XAccountItem) => {
    setBusy(`toggle:${item.username}`)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/x-accounts/${encodeURIComponent(item.username)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !item.enabled }),
      })
      await load()
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy('')
    }
  }

  const remove = async (item: XAccountItem) => {
    if (!window.confirm(`确定删除抓取账号 @${item.username} 吗？删除后下次抓取不再包含该账号。`)) {
      return
    }
    setBusy(`delete:${item.username}`)
    setError('')
    try {
      await apiRequest(`/api/v1/admin/x-accounts/${encodeURIComponent(item.username)}`, {
        method: 'DELETE',
      })
      await load()
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy('')
    }
  }

  const keyword = query.trim().replace(/^@/, '').toLowerCase()
  const visible = items.filter(
    (item) =>
      !keyword ||
      item.username.toLowerCase().includes(keyword) ||
      item.displayName.toLowerCase().includes(keyword),
  )
  const enabledCount = items.filter((item) => item.enabled).length

  return (
    <div className="admin-section">
      {error && <p className="form-error">{error}</p>}
      <div className="admin-list-block">
        <div className="admin-form-head">
          <h2>X 抓取账号</h2>
          <span className="admin-account-summary">
            共 {items.length} 个 · 启用 {enabledCount} 个
          </span>
        </div>
        <p className="admin-message">抓取脚本只读取启用的账号；修改后下一次抓取立即生效。</p>
        <div className="x-account-toolbar">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索 @账号或显示名称"
            aria-label="搜索抓取账号"
            maxLength={60}
          />
        </div>
        <form className="x-account-toolbar" onSubmit={add}>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="@账号，例如 @kaf_info"
            aria-label="新增抓取账号"
            maxLength={16}
          />
          <input
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="显示名称（可选）"
            aria-label="新增账号显示名称"
            maxLength={60}
          />
          <button
            type="submit"
            className="admin-small-button"
            disabled={busy === 'add'}
          >
            {busy === 'add' ? '添加中…' : '添加账号'}
          </button>
        </form>
        {loading && <p className="admin-message">正在读取…</p>}
        {!loading && visible.length === 0 && (
          <p className="admin-message">{keyword ? '没有匹配的账号' : '暂无抓取账号'}</p>
        )}
        {!loading && visible.length > 0 && (
          <div className="admin-list">
            {visible.map((item) => (
              <article className="admin-list-item" key={item.username}>
                <div>
                  <h3>
                    @{item.username}
                    <span className="admin-account-name">
                      {item.displayName || '未设置显示名称'}
                    </span>
                  </h3>
                  <p>{item.enabled ? '已启用，下次抓取时执行' : '已停用，不会抓取'}</p>
                </div>
                <div className="admin-event-meta">
                  <button
                    type="button"
                    className="admin-small-button admin-small-button--muted"
                    onClick={() => void toggle(item)}
                    disabled={Boolean(busy)}
                  >
                    {item.enabled ? '停用' : '启用'}
                  </button>
                  <button
                    type="button"
                    className="admin-small-button admin-small-button--danger"
                    onClick={() => void remove(item)}
                    disabled={Boolean(busy)}
                  >
                    删除
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AdminDashboard({ me, onLogout }: { me: User; onLogout: () => void }) {
  const [section, setSection] = useState<AdminSection>('overview')
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="admin-dashboard">
      <header className="admin-topbar">
        <div className="admin-brand">
          <span className="admin-mark" aria-hidden="true">
            <img className="admin-logo" src="/logo-mark.png" alt="" />
          </span>
          <div>
            <span className="admin-kicker">UNITED OBSERVATION LOG · {APP_VERSION}</span>
            <strong>管理后台</strong>
          </div>
        </div>
        <div className="admin-topbar-actions">
          <span className="admin-user">
            {me.uid} · {me.displayName}
          </span>
          <button
            type="button"
            className="icon-button"
            onClick={(event) => toggleTheme({ x: event.clientX, y: event.clientY })}
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={onLogout}
            aria-label="退出登录"
            title="退出登录"
          >
            <Icon name="logout" size={17} />
          </button>
        </div>
      </header>

      <div className="admin-layout">
        <nav className="admin-nav" aria-label="后台导航">
          {sections.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`admin-tab${section === item.key ? ' is-active' : ''}`}
              onClick={() => setSection(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <main className="admin-main">
          {section === 'overview' && <AdminOverview />}
          {section === 'review' && <ReviewSection />}
          {section === 'accounts' && <XAccountsSection />}
          {section === 'users' && <UsersSection />}
        </main>
      </div>
    </div>
  )
}

export function AdminApp() {
  const { theme, toggleTheme } = useTheme()
  const [me, setMe] = useState<User | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; user: User }>('/api/v1/me')
      .then((payload) => {
        if (!cancelled) setMe(payload.user)
      })
      .catch((err: unknown) => {
        if (!cancelled && isUnauthorized(err)) setMe(null)
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const logout = async () => {
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' })
    } finally {
      setMe(null)
    }
  }

  if (checking) {
    return (
      <div className="admin-gate">
        <p className="admin-message">正在读取…</p>
      </div>
    )
  }

  if (!me) {
    return <AdminLogin onLogin={setMe} theme={theme} onToggleTheme={toggleTheme} />
  }

  if (me.role !== 'admin' && me.role !== 'moderator') {
    return (
      <div className="admin-gate">
        <div className="admin-login-card">
          <div className="admin-login-title">
            <Icon name="shield" size={24} />
            <h1>无管理权限</h1>
          </div>
          <p className="admin-message">当前账号：{me.uid} · {me.displayName}</p>
          <button className="primary-button" type="button" onClick={logout}>
            退出登录
          </button>
        </div>
      </div>
    )
  }

  return <AdminDashboard me={me} onLogout={logout} />
}
