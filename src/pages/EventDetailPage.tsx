import { useEffect, useMemo, useState } from 'react'
import { EventEditSheet } from '../components/ContentEditSheets'
import { EmptyState } from '../components/EmptyState'
import { EventInteractions } from '../components/EventInteractions'
import { EventMiniMap } from '../components/EventMiniMap'
import { Icon } from '../components/Icon'
import { NavigationSheet } from '../components/NavigationSheet'
import { MomentSubmitSheet } from '../components/SubmissionSheet'
import { ApiError, apiRequest } from '../lib/api'
import { nearestNeighborRoute } from '../lib/navigation'
import type { EventItem, EventLocation, GeoPoint, HallSummary } from '../types'

type DetailState =
  | { status: 'loading' }
  | {
      status: 'ready'
      item: EventItem
      hall: HallSummary[]
      locations: EventLocation[]
      checkedIn: boolean
      canManage: boolean
    }
  | { status: 'not_found' }
  | { status: 'error' }

const EMPTY_LOCATIONS: EventLocation[] = []

export function EventDetailPage({ eventId }: { eventId: string }) {
  const [state, setState] = useState<DetailState>({ status: 'loading' })
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [submitOpen, setSubmitOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null)
  const [geoFailed, setGeoFailed] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [checkinBusy, setCheckinBusy] = useState(false)
  const [checkinMessage, setCheckinMessage] = useState('')
  const [checkinError, setCheckinError] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [manageError, setManageError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiRequest<{
      ok: boolean
      item: EventItem
      hall: HallSummary[]
      locations?: EventLocation[]
      checkedIn?: boolean
      canManage?: boolean
    }>(`/api/v1/events/${encodeURIComponent(eventId)}`)
      .then((payload) => {
        if (!cancelled) {
          setState({
            status: 'ready',
            item: payload.item,
            hall: payload.hall ?? [],
            locations: payload.locations ?? [],
            checkedIn: Boolean(payload.checkedIn),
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
  }, [eventId])

  const locationCount = state.status === 'ready' ? state.locations.length : 0

  useEffect(() => {
    if (locationCount < 2 || !('geolocation' in navigator)) return
    let cancelled = false
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        })
        setGeoFailed(false)
      },
      () => {
        if (!cancelled) setGeoFailed(true)
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    )
    return () => {
      cancelled = true
    }
  }, [eventId, locationCount])

  const locations = state.status === 'ready' ? state.locations : EMPTY_LOCATIONS
  const primaryLocation = locations.find((location) => location.isPrimary) ?? locations[0] ?? null
  const orderedLocations = useMemo(() => {
    if (locations.length === 0) return []
    const start = userLocation ?? (primaryLocation ? { lat: primaryLocation.lat, lng: primaryLocation.lng } : null)
    return nearestNeighborRoute(start, locations)
  }, [locations, userLocation, primaryLocation])
  const navigationTarget = orderedLocations[0] ?? null
  const geoAvailable = typeof navigator !== 'undefined' && 'geolocation' in navigator
  const routeLabel = userLocation
    ? '从当前位置出发 · 直线顺路示意'
    : geoFailed || !geoAvailable
      ? '未获取定位，从主位置出发 · 直线顺路示意'
      : '正在获取当前位置… · 直线顺路示意'

  const goBack = () => {
    if (window.history.length > 1) {
      window.history.back()
    } else {
      window.location.hash = '#map'
    }
  }

  const share = async () => {
    const url = window.location.href
    setNotice('')
    try {
      if (navigator.share) {
        await navigator.share({ title: '联合观测日志', url })
      } else {
        await navigator.clipboard.writeText(url)
        setNotice('活动链接已复制。')
      }
    } catch {
      // Closing the share sheet is not an error worth showing.
    }
  }

  const checkIn = async () => {
    if (state.status !== 'ready' || state.checkedIn) return
    setCheckinBusy(true)
    setCheckinMessage('')
    setCheckinError(false)
    try {
      await apiRequest(`/api/v1/events/${encodeURIComponent(eventId)}/checkin`, {
        method: 'POST',
      })
      setState((current) =>
        current.status === 'ready' ? { ...current, checkedIn: true } : current,
      )
      setCheckinMessage('打卡成功，已计入我的观测足迹。')
    } catch (error) {
      setCheckinError(true)
      setCheckinMessage(
        error instanceof ApiError && error.status === 401
          ? '请先登录后再打卡。'
          : '打卡没有成功，请稍后再试。',
      )
    } finally {
      setCheckinBusy(false)
    }
  }

  const removeEvent = async () => {
    if (state.status !== 'ready') return
    if (
      !window.confirm(
        `确定删除活动「${state.item.title}」吗？关联的打卡、评分、评论和神人事件也会一并删除，且无法恢复。`,
      )
    ) {
      return
    }
    setManageError('')
    try {
      await apiRequest(`/api/v1/events/${encodeURIComponent(eventId)}`, { method: 'DELETE' })
      window.location.hash = '#activities'
    } catch (error) {
      setManageError(
        error instanceof ApiError && error.status === 403
          ? '你没有权限删除这场活动。'
          : '删除没有成功，请稍后再试。',
      )
    }
  }

  return (
    <section className="page event-detail-page">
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
              onClick={() => void removeEvent()}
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

      {state.status === 'not_found' && <EmptyState icon="calendar" title="活动不存在" />}

      {state.status === 'error' && <EmptyState icon="calendar" title="暂时无法读取" />}

      {state.status === 'ready' && (
        <>
          <article
            className={`event-hero event-hero--${state.item.mode}${state.item.cover_url ? ' event-hero--with-cover' : ''}`}
          >
            {state.item.cover_url && (
              <img className="event-hero-cover" src={state.item.cover_url} alt="" />
            )}
            <span className="event-hero-ring event-hero-ring--one" aria-hidden="true" />
            <span className="event-hero-ring event-hero-ring--two" aria-hidden="true" />
            <p className="page-eyebrow">EVENT FILE</p>
            <h1>{state.item.title}</h1>
            <div className="detail-chips">
              <span className="chip">{state.item.category === 'official' ? '官方' : '同人'}</span>
              <span className="chip">{state.item.mode === 'online' ? '线上' : '线下'}</span>
              <span className="chip">{state.item.character_tag || '综合'}</span>
              {state.item.event_date === today && <span className="chip">今天</span>}
            </div>
            <div className="event-hero-meta">
              {state.item.event_date}
              {(state.item.start_time || state.item.end_time) && (
                <span>
                  {state.item.start_time || '—'}
                  {state.item.end_time ? `–${state.item.end_time}` : ''}
                </span>
              )}
              <span>
                {state.item.mode === 'online'
                  ? '线上'
                  : [state.item.city, state.item.venue].filter(Boolean).join(' · ') || '线下'}
              </span>
            </div>
          </article>

          <section className="event-checkin-card" aria-label="活动打卡">
            <div>
              <p className="page-eyebrow">CHECK-IN</p>
              <h2>{state.checkedIn ? '已打卡' : '活动打卡'}</h2>
              <p>
                {state.checkedIn
                  ? '已计入我的观测足迹，可在“我的”页面地图查看。'
                  : '打卡后会计入我的观测足迹，并显示在“我的”页面地图中。'}
              </p>
            </div>
            <button
              type="button"
              className={`primary-button event-checkin-button${state.checkedIn ? ' is-done' : ''}`}
              onClick={() => void checkIn()}
              disabled={state.checkedIn || checkinBusy}
            >
              <Icon name={state.checkedIn ? 'check' : 'pin'} size={16} />
              {state.checkedIn ? '已打卡' : checkinBusy ? '打卡中…' : '打卡活动'}
            </button>
          </section>
          {checkinMessage && (
            <p
              className={`${checkinError ? 'form-error' : 'form-success'} event-checkin-message`}
              role="status"
            >
              {checkinMessage}
            </p>
          )}

          <dl className="detail-meta">
            <div>
              <dt>日期</dt>
              <dd>{state.item.event_date}</dd>
            </div>
            {(state.item.start_time || state.item.end_time) && (
              <div>
                <dt>时间</dt>
                <dd>
                  {state.item.start_time || '—'}
                  {state.item.end_time ? ` – ${state.item.end_time}` : ''}
                </dd>
              </div>
            )}
            <div>
              <dt>地点</dt>
              <dd>
                {state.item.mode === 'online'
                  ? '线上'
                  : [state.item.city, state.item.venue].filter(Boolean).join(' · ') || '—'}
              </dd>
            </div>
            {state.item.host && (
              <div>
                <dt>主办方</dt>
                <dd>{state.item.host}</dd>
              </div>
            )}
          </dl>

          {state.item.category === 'fan' &&
            state.item.group_name &&
            state.item.group_number && (
              <section className="event-group-card" aria-label="活动群">
                <span className="event-group-icon" aria-hidden="true">
                  <Icon name="user" size={20} />
                </span>
                <div className="event-group-main">
                  <p className="page-eyebrow">EVENT GROUP</p>
                  <h2>{state.item.group_name}</h2>
                  <p className="event-group-number">群号：{state.item.group_number}</p>
                </div>
                {state.item.group_link && (
                  <a
                    className="event-group-link"
                    href={state.item.group_link}
                    target="_blank"
                    rel="noreferrer"
                  >
                    加入 QQ 群
                    <Icon name="chevron" size={16} />
                  </a>
                )}
              </section>
            )}

          {state.locations.length > 0 && (
            <section className="event-section event-location-section">
              <div className="section-heading">
                <h2>活动位置</h2>
                {state.locations.length > 1 && <span>{state.locations.length} 个打卡点</span>}
              </div>
              <EventMiniMap
                orderedLocations={orderedLocations}
                userLocation={userLocation}
                navigationTarget={navigationTarget}
                onNavigate={() => setNavOpen(true)}
                title={state.item.title}
              />
              {state.locations.length > 1 && (
                <div className="route-panel">
                  <div className="route-panel-head">
                    <h3>打卡路线</h3>
                    <span>{routeLabel}</span>
                  </div>
                  <ol className="route-list">
                    {orderedLocations.map((location, index) => (
                      <li
                        className={`route-item${
                          navigationTarget?.id === location.id ? ' is-target' : ''
                        }`}
                        key={location.id}
                      >
                        <span className="route-index">{index + 1}</span>
                        <div className="route-copy">
                          <strong>{location.name}</strong>
                          <span className="route-tags">
                            {location.isPrimary && <span className="tag tag--official">主位置</span>}
                            {navigationTarget?.id === location.id && (
                              <span className="tag tag--today">路线第 1 站</span>
                            )}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}

          {state.hall.length > 0 && (
            <section className="event-section">
              <div className="section-heading">
                <h2>本期神人榜</h2>
                <span>{state.hall.length} 条</span>
              </div>
              <div className="related-hall-list">
                {state.hall.map((entry) => (
                  <a className="related-hall" href={`#moment/${encodeURIComponent(entry.id)}`} key={entry.id}>
                    <span className="related-hall-main">
                      <span className="event-tags">
                        <span className="tag tag--fan">{entry.tag}</span>
                      </span>
                      <strong>{entry.title}</strong>
                    </span>
                    <span className="related-hall-score">
                      <small>神人指数</small>
                      <b>{entry.score.toFixed(1)}</b>
                    </span>
                    <Icon name="chevron" size={18} />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="event-section">
            <div className="section-heading">
              <h2>关于这场观测</h2>
            </div>
            <p className="event-description">{state.item.description || '—'}</p>
          </section>

          <div className="event-actions">
            <button type="button" className="secondary-button" onClick={share}>
              <Icon name="share" size={16} />
              分享活动
            </button>
            <button type="button" className="primary-button" onClick={() => setSubmitOpen(true)}>
              <Icon name="send" size={16} />
              投稿本期神人事件
            </button>
          </div>
          {notice && (
            <p className="form-success event-notice" role="status">
              {notice}
            </p>
          )}

          <EventInteractions eventId={eventId} />

          {editOpen && (
            <EventEditSheet
              event={state.item}
              onClose={() => setEditOpen(false)}
              onSaved={() => window.location.reload()}
            />
          )}
        </>
      )}

      {submitOpen && (
        <MomentSubmitSheet
          initialEventId={eventId}
          onClose={() => setSubmitOpen(false)}
          onSubmitted={(message) => {
            setSubmitOpen(false)
            setNotice(message)
          }}
        />
      )}

      {navOpen && navigationTarget && (
        <NavigationSheet target={navigationTarget} onClose={() => setNavOpen(false)} />
      )}
    </section>
  )
}
