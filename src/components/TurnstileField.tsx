import { forwardRef, useState } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'

interface Props {
  /** undefined：配置读取中；null：未启用；string：site key */
  siteKey: string | null | undefined
  action: 'login' | 'register'
  theme?: 'auto' | 'light' | 'dark'
  onToken: (token: string) => void
}

export const TurnstileField = forwardRef<TurnstileInstance | null, Props>(function TurnstileField(
  { siteKey, action, theme = 'auto', onToken },
  ref,
) {
  const [loadFailed, setLoadFailed] = useState(false)

  if (siteKey === undefined) {
    return (
      <div className="turnstile-field">
        <span className="turnstile-status">正在加载人机验证…</span>
      </div>
    )
  }
  if (!siteKey) {
    return (
      <div className="turnstile-field">
        <span className="turnstile-status turnstile-status--error">人机验证暂不可用，请稍后再试</span>
      </div>
    )
  }
  if (loadFailed) {
    return (
      <div className="turnstile-field">
        <span className="turnstile-status turnstile-status--error">
          人机验证加载失败，请刷新页面重试
        </span>
      </div>
    )
  }

  return (
    <div className="turnstile-field">
      <Turnstile
        ref={ref}
        siteKey={siteKey}
        options={{ action, theme, language: 'zh-CN', size: 'flexible' }}
        onSuccess={(token) => onToken(token)}
        onExpire={() => onToken('')}
        onError={() => onToken('')}
        scriptOptions={{
          onError: () => {
            setLoadFailed(true)
            onToken('')
          },
        }}
      />
    </div>
  )
})
