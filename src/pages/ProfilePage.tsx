import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'

export function ProfilePage() {
  return (
    <section className="page profile-page">
      <PageHeader
        eyebrow="MY LOG"
        title="我的"
        subtitle="记录从这里开始。"
      />

      <div className="profile-card">
        <div className="profile-avatar" aria-hidden="true">
          <Icon name="user" size={28} />
        </div>
        <div>
          <p className="profile-kicker">GUEST OBSERVER</p>
          <h2>未登录</h2>
          <p className="profile-copy">登录后可以保存观测记录、评分和投稿。</p>
        </div>
      </div>

      <div className="profile-features">
        <div className="profile-feature">
          <span className="profile-feature-icon">
            <Icon name="calendar" size={18} />
          </span>
          <div>
            <h3>我的观测记录</h3>
            <p>参与过的活动会保存在这里。</p>
          </div>
          <span className="chip chip--muted">未开放</span>
        </div>
        <div className="profile-feature">
          <span className="profile-feature-icon">
            <Icon name="spark" size={18} />
          </span>
          <div>
            <h3>我的评分与投稿</h3>
            <p>评分、评论和神人榜投稿会汇总在这里。</p>
          </div>
          <span className="chip chip--muted">未开放</span>
        </div>
      </div>

      <button className="primary-button" type="button" disabled>
        <Icon name="lock" size={16} />
        登录功能即将接入
      </button>

      <footer className="app-footer">
        <span>开发与运营：神椿市联合观测站</span>
        <span>非官方粉丝项目 · 与 KAMITSUBAKI STUDIO 无关</span>
      </footer>
    </section>
  )
}
