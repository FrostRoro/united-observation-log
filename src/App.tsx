import { useEffect, useState } from 'react'
import './App.css'

type Health = {
  ok: boolean
  service: string
  version: string
  runtime: string
}

type ApiState =
  | { kind: 'loading' }
  | { kind: 'ok'; data: Health }
  | { kind: 'error'; message: string }

function App() {
  const [api, setApi] = useState<ApiState>({ kind: 'loading' })

  useEffect(() => {
    let alive = true

    fetch('/api/v1/health')
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const data = (await response.json()) as Health
        if (alive) setApi({ kind: 'ok', data })
      })
      .catch((error: unknown) => {
        if (alive) {
          setApi({
            kind: 'error',
            message: error instanceof Error ? error.message : '请求失败',
          })
        }
      })

    return () => {
      alive = false
    }
  }, [])

  return (
    <main className="shell">
      <div className="eyebrow">UNITED OBSERVATION LOG · 非官方粉丝项目</div>
      <h1>联合观测日志</h1>
      <p className="lead">
        由神椿市联合观测站开发与维护的活动地图、观测记录与社区资讯平台。项目刚刚启动，接下来会把原型里的地图、活动、神人榜与资讯逐步接入真实后端。
      </p>

      <section className="status-card" aria-live="polite">
        <div className="status-head">
          <span className="status-dot" data-state={api.kind} />
          <span className="status-label">
            {api.kind === 'loading'
              ? '正在检查 Cloudflare Worker API…'
              : api.kind === 'ok'
                ? 'Worker API 已连接'
                : 'Worker API 暂不可用'}
          </span>
        </div>

        {api.kind === 'ok' && (
          <dl className="status-grid">
            <div>
              <dt>服务</dt>
              <dd>{api.data.service}</dd>
            </div>
            <div>
              <dt>版本</dt>
              <dd>v{api.data.version}</dd>
            </div>
            <div>
              <dt>运行时</dt>
              <dd>{api.data.runtime}</dd>
            </div>
          </dl>
        )}

        {api.kind === 'error' && <p className="error">接口检查失败：{api.message}</p>}
      </section>

      <footer className="foot">
        <span>开发与运营：神椿市联合观测站</span>
        <span>非官方粉丝项目 · 与 KAMITSUBAKI STUDIO 无关</span>
      </footer>
    </main>
  )
}

export default App
