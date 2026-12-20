import { useEffect, useState } from 'react'
import './App.css'
import { Icon, type IconName } from './components/Icon'
import { useTheme } from './lib/useTheme'
import { ActivitiesPage } from './pages/ActivitiesPage'
import { HallPage } from './pages/HallPage'
import { MapPage } from './pages/MapPage'
import { NewsPage } from './pages/NewsPage'
import { ProfilePage } from './pages/ProfilePage'
import type { TabKey } from './types'

const tabs: Array<{ key: TabKey; label: string; icon: IconName }> = [
  { key: 'activities', label: '活动', icon: 'calendar' },
  { key: 'hall', label: '神人榜', icon: 'spark' },
  { key: 'map', label: '地图', icon: 'map' },
  { key: 'news', label: '资讯', icon: 'news' },
  { key: 'profile', label: '我的', icon: 'user' },
]

const isTabKey = (value: string): value is TabKey => tabs.some((tab) => tab.key === value)

function tabFromHash(): TabKey {
  const value = window.location.hash.replace(/^#\/?/, '')
  return isTabKey(value) ? value : 'map'
}

function App() {
  const [tab, setTab] = useState<TabKey>(() => tabFromHash())
  const { theme, toggleTheme } = useTheme()

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const selectTab = (next: TabKey) => {
    setTab(next)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${next}`)
  }

  return (
    <div className="app">
      <header className="app-topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="orbit" size={24} />
          </span>
          <div className="brand-copy">
            <span className="brand-kicker">UNITED OBSERVATION LOG</span>
            <strong>联合观测日志</strong>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
          </button>
          <span className="fan-badge">非官方粉丝项目</span>
        </div>
      </header>

      <main className="app-main">
        {tab === 'activities' && <ActivitiesPage />}
        {tab === 'hall' && <HallPage />}
        {tab === 'map' && <MapPage />}
        {tab === 'news' && <NewsPage />}
        {tab === 'profile' && <ProfilePage />}
      </main>

      <nav className="app-nav" aria-label="主导航">
        {tabs.map((item) => {
          const active = tab === item.key
          return (
            <button
              key={item.key}
              type="button"
              className={`nav-item${item.key === 'map' ? ' nav-item--map' : ''}${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => selectTab(item.key)}
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={21} />
              </span>
              <span className="nav-label">{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

export default App
