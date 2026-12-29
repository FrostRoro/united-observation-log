import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import { Icon } from '../components/Icon'
import { ImageUploadField } from '../components/ImageUploadField'
import { TurnstileField } from '../components/TurnstileField'
import { PageHeader } from '../components/PageHeader'
import { ProfileCheckinMap } from '../components/ProfileCheckinMap'
import { ApiError, apiRequest, errorCode } from '../lib/api'
import { APP_VERSION } from '../lib/version'
import type { CheckinItem, MyStats, MySubmissions, User } from '../types'

type AuthMode = 'login' | 'register' | 'forgot'

const errorText = (code: string): string => {
  switch (code) {
    case 'invalid_credentials':
      return '邮箱或密码不正确'
    case 'email_taken':
      return '该邮箱已注册'
    case 'invalid_email':
      return '邮箱格式不正确'
    case 'invalid_password':
      return '密码需要 8 到 128 位'
    case 'password_mismatch':
      return '两次输入的密码不一致'
    case 'turnstile_required':
      return '请先完成人机验证'
    case 'turnstile_failed':
      return '人机验证未通过，请重试'
    case 'turnstile_unavailable':
      return '人机验证暂不可用，请稍后再试'
    case 'invalid_nickname':
      return '昵称需要 1 到 10 个字符'
    case 'invalid_input':
      return '请检查填写内容'
    case 'email_unavailable':
      return '账号未绑定邮箱'
    case 'verification_rate_limited':
      return '验证邮件发送过于频繁，请稍后再试'
    case 'email_send_failed':
      return '邮件发送失败，请稍后再试'
    case 'invalid_reset_code':
      return '验证码不正确，请重新输入'
    case 'reset_code_expired':
      return '验证码已过期，请重新发送'
    case 'reset_code_too_many_attempts':
      return '验证码错误次数过多，请重新发送'
    case 'reset_rate_limited':
      return '验证码发送过于频繁，请稍后再试'
    case 'network_error':
      return '网络异常，请稍后再试'
    default:
      return '操作失败，请稍后再试'
  }
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

export function ProfilePage() {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(true)
  const [mode, setMode] = useState<AuthMode>('login')
  const [registerName, setRegisterName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null | undefined>(undefined)
  const turnstileRef = useRef<TurnstileInstance | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [resetNotice, setResetNotice] = useState('')
  const [verificationStatus, setVerificationStatus] = useState<{
    kind: 'success' | 'error'
    message: string
  } | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState<'wechat' | 'alipay' | null>(null)
  const [stats, setStats] = useState<MyStats | null>(null)
  const [submissions, setSubmissions] = useState<MySubmissions | null>(null)
  const [checkins, setCheckins] = useState<CheckinItem[] | null>(null)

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

  useEffect(() => {
    let cancelled = false
    apiRequest<{ ok: boolean; user: User }>('/api/v1/me')
      .then((payload) => {
        if (cancelled) return
        setUser(payload.user)
        setDisplayName(payload.user.displayName)
        setAvatarUrl(payload.user.avatarUrl ?? '')
      })
      .catch((err: unknown) => {
        if (cancelled || isUnauthorized(err)) return
        setError(errorText(errorCode(err)))
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!editOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEditOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editOpen])

  useEffect(() => {
    if (!paymentOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPaymentOpen(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [paymentOpen])

  useEffect(() => {
    const refreshProfile = () => {
      if (document.visibilityState !== 'visible') return
      apiRequest<{ ok: boolean; user: User }>('/api/v1/me')
        .then((payload) => {
          setUser(payload.user)
          setDisplayName(payload.user.displayName)
          setAvatarUrl(payload.user.avatarUrl ?? '')
        })
        .catch(() => undefined)
    }
    window.addEventListener('focus', refreshProfile)
    document.addEventListener('visibilitychange', refreshProfile)
    return () => {
      window.removeEventListener('focus', refreshProfile)
      document.removeEventListener('visibilitychange', refreshProfile)
    }
  }, [])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    Promise.all([
      apiRequest<{ ok: boolean; stats: MyStats }>('/api/v1/me/stats'),
      apiRequest<{ ok: boolean } & MySubmissions>('/api/v1/me/submissions'),
      apiRequest<{ ok: boolean; items: CheckinItem[] }>('/api/v1/me/checkins'),
    ])
      .then(([statsPayload, submissionsPayload, checkinPayload]) => {
        if (cancelled) return
        setStats(statsPayload.stats)
        setSubmissions({
          moment: submissionsPayload.moment ?? [],
          news: submissionsPayload.news ?? [],
          event: submissionsPayload.event ?? [],
        })
        setCheckins(checkinPayload.items ?? [])
      })
      .catch(() => {
        if (!cancelled) {
          setStats(null)
          setSubmissions(null)
          setCheckins(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (mode === 'register' && Array.from(registerName.trim()).length > 10) {
      setError(errorText('invalid_nickname'))
      return
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError(errorText('password_mismatch'))
      return
    }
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
      const payload = await apiRequest<{
        ok: boolean
        user: User
        verificationEmailSent?: boolean
      }>(
        mode === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(
            mode === 'register'
              ? {
                  email,
                  password,
                  confirmPassword,
                  displayName: registerName.trim() || undefined,
                  turnstileToken,
                }
              : { email, password, turnstileToken },
          ),
        },
      )
      setUser(payload.user)
      setDisplayName(payload.user.displayName)
      setAvatarUrl(payload.user.avatarUrl ?? '')
      setPassword('')
      setConfirmPassword('')
      setTurnstileToken('')
      setResetNotice('')
      setEditOpen(false)
      if (mode === 'register') {
        setVerificationStatus(
          payload.verificationEmailSent === false
            ? {
                kind: 'error',
                message: '账号已创建，但验证邮件发送失败；请稍后在“我的”页面重发。',
              }
            : {
                kind: 'success',
                message: '验证邮件已发送，请查收邮箱并点击验证链接。',
              },
        )
        setRegisterName('')
        setMode('login')
      } else {
        setVerificationStatus(null)
      }
    } catch (err) {
      setError(errorText(errorCode(err)))
      setTurnstileToken('')
      turnstileRef.current?.reset()
    } finally {
      setBusy(false)
    }
  }

  const sendResetCode = async () => {
    if (!email.trim()) {
      setError(errorText('invalid_email'))
      return
    }
    setBusy(true)
    setError('')
    setResetNotice('')
    try {
      await apiRequest('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      })
      setResetSent(true)
      setResetNotice('如果该邮箱已注册，验证码已发送。请查收邮箱，验证码 10 分钟内有效。')
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (password !== confirmPassword) {
      setError(errorText('password_mismatch'))
      return
    }
    if (!/^\d{6}$/.test(resetCode.trim())) {
      setError('请输入 6 位邮箱验证码')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          code: resetCode.trim(),
          password,
          confirmPassword,
        }),
      })
      setPassword('')
      setConfirmPassword('')
      setResetCode('')
      setResetSent(false)
      setError('')
      setMode('login')
      setResetNotice('密码已修改，请使用新密码登录。')
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  const resendVerification = async () => {
    setBusy(true)
    setVerificationStatus(null)
    try {
      const payload = await apiRequest<{ ok: boolean; alreadyVerified?: boolean }>(
        '/api/v1/auth/resend-verification',
        { method: 'POST' },
      )
      if (payload.alreadyVerified) {
        setUser((current) => (current ? { ...current, emailVerified: true } : current))
        setVerificationStatus({ kind: 'success', message: '邮箱已经验证，无需重复发送。' })
      } else {
        setVerificationStatus({ kind: 'success', message: '验证邮件已发送，请查收邮箱。' })
      }
    } catch (err) {
      setVerificationStatus({ kind: 'error', message: errorText(errorCode(err)) })
    } finally {
      setBusy(false)
    }
  }

  const openEdit = () => {
    if (!user) return
    setDisplayName(user.displayName)
    setAvatarUrl(user.avatarUrl ?? '')
    setError('')
    setEditOpen(true)
  }

  const closeEdit = () => {
    setEditOpen(false)
    setError('')
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = await apiRequest<{ ok: boolean; user: User }>('/api/v1/me', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, avatarUrl }),
      })
      setUser(payload.user)
      setDisplayName(payload.user.displayName)
      setAvatarUrl(payload.user.avatarUrl ?? '')
      setEditOpen(false)
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      await apiRequest<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' })
      setUser(null)
      setMode('login')
      setEmail('')
      setPassword('')
      setEditOpen(false)
      setVerificationStatus(null)
      setStats(null)
      setSubmissions(null)
    } catch (err) {
      setError(errorText(errorCode(err)))
    } finally {
      setBusy(false)
    }
  }

  if (checking) {
    return (
      <section className="page">
        <PageHeader eyebrow="MY LOG" title="我的" />
        <p className="loading-line">正在读取…</p>
      </section>
    )
  }

  if (!user && mode === 'forgot') {
    return (
      <section className="page profile-page">
        <button
          type="button"
          className="detail-back"
          onClick={() => {
            setMode('login')
            setError('')
            setResetNotice('')
            setResetSent(false)
            setResetCode('')
            setPassword('')
            setConfirmPassword('')
          }}
        >
          <Icon name="back" size={18} />
          返回登录
        </button>
        <PageHeader eyebrow="RESET PASSWORD" title="找回密码" />

        <form className="auth-card" onSubmit={submitReset}>
          <p className="field-hint">
            先验证账号邮箱，再设置新密码。验证码会在 10 分钟内失效。
          </p>
          <label className="field">
            <span>邮箱</span>
            <input
              type="email"
              name="reset-email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <button
            type="button"
            className="secondary-button"
            onClick={sendResetCode}
            disabled={busy}
          >
            {busy && !resetSent ? '正在发送…' : resetSent ? '重新发送验证码' : '发送邮箱验证码'}
          </button>
          {resetNotice && (
            <p className="form-success" role="status">
              {resetNotice}
            </p>
          )}
          {resetSent && (
            <>
              <label className="field">
                <span>邮箱验证码</span>
                <input
                  type="text"
                  name="reset-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={resetCode}
                  onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  maxLength={6}
                  placeholder="6 位数字"
                  required
                />
              </label>
              <label className="field">
                <span>新密码</span>
                <input
                  type="password"
                  name="reset-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                />
              </label>
              <label className="field">
                <span>确认新密码</span>
                <input
                  type="password"
                  name="reset-confirm-password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                />
              </label>
            </>
          )}
          {error && <p className="form-error">{error}</p>}
          {resetSent && (
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? '请稍候…' : '修改密码'}
            </button>
          )}
        </form>
      </section>
    )
  }

  if (!user && mode === 'register') {
    return (
      <section className="page profile-page">
        <button
          type="button"
          className="detail-back"
          onClick={() => {
            setMode('login')
            setError('')
            setTurnstileToken('')
            setConfirmPassword('')
          }}
        >
          <Icon name="back" size={18} />
          返回登录
        </button>
        <PageHeader eyebrow="CREATE ACCOUNT" title="注册新账号" />

        <form className="auth-card" onSubmit={submitAuth}>
          <label className="field">
            <span>昵称（最多 10 个字符）</span>
            <input
              type="text"
              name="nickname"
              autoComplete="nickname"
              value={registerName}
              onChange={(event) => setRegisterName(event.target.value)}
              maxLength={10}
              placeholder="留空使用默认昵称"
            />
          </label>
          <label className="field">
            <span>邮箱</span>
            <input
              type="email"
              name="email"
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
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          <label className="field">
            <span>确认密码</span>
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          <TurnstileField
            ref={turnstileRef}
            siteKey={turnstileSiteKey}
            action="register"
            onToken={setTurnstileToken}
          />
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? '请稍候…' : '注册'}
          </button>
        </form>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="page profile-page">
        <PageHeader eyebrow="MY LOG" title="我的" />

        {resetNotice && (
          <p className="form-success" role="status">
            {resetNotice}
          </p>
        )}

        <form className="auth-card" onSubmit={submitAuth}>
          <label className="field">
            <span>邮箱</span>
            <input
              type="email"
              name="email"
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
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          <TurnstileField
            ref={turnstileRef}
            siteKey={turnstileSiteKey}
            action="login"
            onToken={setTurnstileToken}
          />
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? '请稍候…' : '登录'}
          </button>
          <div className="auth-links">
            <button
              type="button"
              className="auth-switch"
              onClick={() => {
                setMode('forgot')
                setError('')
                setResetNotice('')
                setResetSent(false)
                setResetCode('')
                setPassword('')
                setConfirmPassword('')
              }}
            >
              忘记密码
            </button>
            <button
              type="button"
              className="auth-switch"
              onClick={() => {
                setMode('register')
                setError('')
                setResetNotice('')
                setTurnstileToken('')
                setConfirmPassword('')
              }}
            >
              注册一个新账号
            </button>
          </div>
        </form>
      </section>
    )
  }

  const initial = user.displayName.trim().slice(0, 1).toUpperCase() || '观'
  const fullName = user.displayName.endsWith(user.uid)
    ? user.displayName
    : `${user.displayName}${user.uid}`
  const nicknamePreview = (() => {
    const value = displayName.trim()
    if (!value) return fullName
    return value.endsWith(user.uid) ? value : `${value}${user.uid}`
  })()

  return (
    <>
      <section className="page profile-page">
        <PageHeader eyebrow="MY LOG" title="我的" />

        <div className="profile-card">
          <div className="profile-card-top">
            {user.avatarUrl ? (
              <img className="profile-avatar profile-avatar--image" src={user.avatarUrl} alt="" />
            ) : (
              <div className="profile-avatar" aria-hidden="true">
                {initial}
              </div>
            )}
            <div className="profile-main">
              <h2>{fullName}</h2>
              <p className="profile-email">{user.email}</p>
              <p className="profile-email-status">
                <span className={user.emailVerified ? 'chip' : 'chip chip--muted'}>
                  {user.emailVerified ? '已验证' : '未验证'}
                </span>
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={logout}
              disabled={busy}
              aria-label="退出登录"
              title="退出登录"
            >
              <Icon name="logout" size={17} />
            </button>
          </div>

          <div className="profile-actions">
            {!user.emailVerified && (
              <button
                type="button"
                className="secondary-button"
                onClick={resendVerification}
                disabled={busy || !user.email}
              >
                {busy ? '请稍候…' : '重新发送验证邮件'}
              </button>
            )}
            <button type="button" className="secondary-button" onClick={openEdit}>
              <Icon name="edit" size={15} />
              编辑资料
            </button>
          </div>
        </div>
      {verificationStatus && (
        <p
          className={
            verificationStatus.kind === 'success'
              ? 'form-success profile-notice'
              : 'form-error profile-notice'
          }
          role="status"
          aria-live="polite"
        >
          {verificationStatus.message}
        </p>
      )}

      <div className="profile-stats">
        <div>
          <b>{stats ? stats.moments + stats.news + stats.events : '—'}</b>
          <span>我的投稿</span>
        </div>
        <div>
          <b>{stats ? stats.comments : '—'}</b>
          <span>我的评论</span>
        </div>
        <div>
          <b>{stats ? stats.ratings : '—'}</b>
          <span>我的评分</span>
        </div>
        <div>
          <b>{stats ? stats.checkins : '—'}</b>
          <span>我的打卡</span>
        </div>
      </div>

      <section className="profile-section">
        <div className="section-heading">
          <h2>我的打卡地图</h2>
          <span>{checkins ? `${checkins.length} 场` : '—'}</span>
        </div>
        {!checkins ? (
          <p className="profile-empty">正在读取打卡记录…</p>
        ) : checkins.length === 0 ? (
          <p className="profile-empty">
            还没有打卡活动，去 <a href="#activities">活动页</a> 看看。
          </p>
        ) : (
          <>
            {checkins.some(
              (item) =>
                typeof item.lat === 'number' &&
                typeof item.lng === 'number' &&
                Number.isFinite(item.lat) &&
                Number.isFinite(item.lng),
            ) && <ProfileCheckinMap items={checkins} />}
            <div className="checkin-list">
              {checkins.map((item) => (
                <a
                  className="checkin-item"
                  href={`#event/${encodeURIComponent(item.eventId)}`}
                  key={item.eventId}
                >
                  <span className="checkin-date">{item.eventDate}</span>
                  <span className="checkin-copy">
                    <strong>{item.title}</strong>
                    <small>
                      {item.mode === 'online'
                        ? '线上活动'
                        : item.locationName || [item.city, item.venue].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  <Icon name="chevron" size={16} />
                </a>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="profile-section">
        <div className="section-heading">
          <h2>我的投稿</h2>
          <span>等待审核的记录</span>
        </div>
        {!submissions || submissions.moment.length + submissions.news.length + submissions.event.length === 0 ? (
          <p className="profile-empty">还没有投稿</p>
        ) : (
          <div className="my-submissions">
            {submissions.moment.map((item) => (
              <article className="my-submission" key={`moment-${item.id}`}>
                <div>
                  <span className="event-tags">
                    <span className="tag tag--fan">神人事件</span>
                    <span className={`tag tag--${item.status}`}>
                      {item.status === 'approved'
                        ? '已通过'
                        : item.status === 'rejected'
                          ? '未通过'
                          : '待审核'}
                    </span>
                  </span>
                  <strong>{item.title}</strong>
                  <small>{item.eventTitle || '关联活动'}</small>
                  {item.reviewNote && <p>审核说明：{item.reviewNote}</p>}
                </div>
                {item.status === 'approved' && (
                  <a className="my-submission-link" href="#hall">
                    查看
                  </a>
                )}
              </article>
            ))}
            {submissions.news.map((item) => (
              <article className="my-submission" key={`news-${item.id}`}>
                <div>
                  <span className="event-tags">
                    <span className="tag tag--fan">{item.category}</span>
                    <span className={`tag tag--${item.status}`}>
                      {item.status === 'approved'
                        ? '已通过'
                        : item.status === 'rejected'
                          ? '未通过'
                          : '待审核'}
                    </span>
                  </span>
                  <strong>{item.title}</strong>
                  <small>社区动态</small>
                  {item.reviewNote && <p>审核说明：{item.reviewNote}</p>}
                </div>
              </article>
            ))}
            {submissions.event.map((item) => (
              <article className="my-submission" key={`event-${item.id}`}>
                <div>
                  <span className="event-tags">
                    <span className="tag tag--fan">{item.category === 'official' ? '官方' : '同人'}</span>
                    <span className={`tag tag--${item.status}`}>
                      {item.status === 'approved'
                        ? '已通过'
                        : item.status === 'rejected'
                          ? '未通过'
                          : '待审核'}
                    </span>
                  </span>
                  <strong>{item.title}</strong>
                  <small>
                    {item.eventDate} · {item.mode === 'online' ? '线上' : [item.city, item.venue].filter(Boolean).join(' · ') || '线下'}
                  </small>
                  {item.reviewNote && <p>审核说明：{item.reviewNote}</p>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="profile-section">
        <div className="section-heading">
          <h2>让观测站继续运转</h2>
          <span>全站免费</span>
        </div>
        <div className="support-card">
          <div className="event-tags">
            <span className="tag tag--fan">自愿赞助</span>
            <span className="tag tag--today">无付费功能</span>
          </div>
          <p>
            联合观测日志的所有功能对观测者完全免费，服务器、域名和内容审核的成本由自愿赞助覆盖。
          </p>
          <div className="support-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setPaymentOpen('wechat')}
            >
              微信
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setPaymentOpen('alipay')}
            >
              支付宝
            </button>
          </div>
        </div>
        <a className="support-contributors" href="#contributors">
          <span>贡献名单（暂未开放，敬请期待）</span>
          <Icon name="chevron" size={16} />
        </a>
      </section>

      <section className="profile-section">
        <div className="section-heading">
          <h2>关于观测站</h2>
        </div>
        <div className="about-list">
          <details>
            <summary>观测站公约</summary>
            <p>待填写</p>
          </details>
          <details>
            <summary>隐私与授权</summary>
            <ul className="about-license-list">
              <li>
                <a href="/licenses/agpl-3.0.txt" target="_blank" rel="noreferrer">
                  AGPL-3.0 代码许可
                </a>
              </li>
              <li>
                <a href="/licenses/cc-by-nc-sa-4.0.txt" target="_blank" rel="noreferrer">
                  CC BY-NC-SA 4.0 内容许可
                </a>
              </li>
            </ul>
          </details>
          <details>
            <summary>联系与反馈</summary>
            <div className="contact-card">
              <p>神椿市联合观测站总群</p>
              <p className="contact-card-number">群号：912827350</p>
              <a
                className="primary-button"
                href="https://qm.qq.com/q/WomDCpsxmW"
                target="_blank"
                rel="noreferrer"
              >
                点击入群
              </a>
            </div>
          </details>
        </div>
      </section>

      <footer className="app-footer">
        <span>开发与运营：神椿市联合观测站</span>
        <span>非官方粉丝项目 · 与 KAMITSUBAKI STUDIO 及 THINKR 无关</span>
        <span>版本 {APP_VERSION}</span>
      </footer>
    </section>

      {createPortal(
        paymentOpen && (
          <div className="payment-layer">
            <div className="sheet-backdrop" onClick={() => setPaymentOpen(null)} />
            <section
              className="payment-modal"
              role="dialog"
              aria-modal="true"
              aria-label={paymentOpen === 'wechat' ? '微信收款码' : '支付宝收款码'}
            >
              <header className="payment-head">
                <div>
                  <p className="page-eyebrow">SUPPORT</p>
                  <h2>{paymentOpen === 'wechat' ? '微信收款码' : '支付宝收款码'}</h2>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setPaymentOpen(null)}
                  aria-label="关闭"
                >
                  <Icon name="close" size={17} />
                </button>
              </header>
              <div className="payment-qr">
                <img
                  src={paymentOpen === 'wechat' ? '/payment/wechat.jpg' : '/payment/alipay.jpg'}
                  alt={paymentOpen === 'wechat' ? '微信收款码' : '支付宝收款码'}
                />
              </div>
              <p className="payment-note">
                使用{paymentOpen === 'wechat' ? '微信' : '支付宝'}扫码，感谢你的支持。
              </p>
            </section>
          </div>
        ),
        document.body,
      )}

      {createPortal(
        <div className={`sheet-layer${editOpen ? ' is-open' : ''}`} aria-hidden={!editOpen}>
          <div className="sheet-backdrop" onClick={closeEdit} />
          <section className="profile-sheet" role="dialog" aria-modal="true" aria-label="编辑资料">
            <div className="sheet-handle" aria-hidden="true" />
            <header className="sheet-head">
              <div>
                <p className="page-eyebrow">EDIT PROFILE</p>
                <h2>编辑资料</h2>
              </div>
              <button type="button" className="icon-button" onClick={closeEdit} aria-label="关闭">
                <Icon name="close" size={17} />
              </button>
            </header>

            <form className="sheet-form" onSubmit={saveProfile}>
              <label className="field">
                <span>昵称（最多 10 个字符）</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={10}
                  required
                />
                <small className="char-count">{Array.from(displayName.trim()).length}/10</small>
                <p className="field-hint">显示为：{nicknamePreview}</p>
              </label>
              <ImageUploadField
                value={avatarUrl ? [avatarUrl] : []}
                onChange={(urls) => setAvatarUrl(urls[0] ?? '')}
                max={1}
                label="头像"
                buttonText={avatarUrl ? '更换头像' : '上传头像'}
                hint="支持 JPG、PNG、WebP，自动裁剪为 1:1，压缩后不超过 500KB。"
                crop
                cropAspect={1}
                cropTitle="裁剪头像"
                cropEyebrow="CROP AVATAR"
                cropFileName="avatar"
                targetBytes={500 * 1024}
                maxOutputBytes={500 * 1024}
                maxWidthOrHeight={1024}
                onBusyChange={setAvatarUploading}
              />
              {error && <p className="form-error">{error}</p>}
              <div className="sheet-actions">
                <button type="button" className="secondary-button" onClick={closeEdit} disabled={busy}>
                  取消
                </button>
                <button
                  className="primary-button"
                  type="submit"
                  disabled={busy || avatarUploading}
                >
                  {busy || avatarUploading ? '请稍候…' : '保存'}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}
