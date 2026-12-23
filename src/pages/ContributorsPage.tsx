import { Icon } from '../components/Icon'

export function ContributorsPage() {
  const goBack = () => {
    if (window.history.length > 1) {
      window.history.back()
    } else {
      window.location.hash = '#profile'
    }
  }

  return (
    <section className="page contributors-page">
      <button type="button" className="detail-back" onClick={goBack}>
        <Icon name="back" size={18} />
        返回
      </button>
      <div className="contributors-placeholder">
        <p className="page-eyebrow">CONTRIBUTORS</p>
        <h1>贡献名单</h1>
        <p>暂未开放，敬请期待。</p>
      </div>
    </section>
  )
}
