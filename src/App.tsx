import { useEffect, useState } from 'react'
import './App.css'
import { Icon, type IconName } from './components/Icon'
import { useTheme } from './lib/useTheme'
import { ActivitiesPage } from './pages/ActivitiesPage'
import { CommunityPage } from './pages/CommunityPage'
import { ContributorsPage } from './pages/ContributorsPage'
import { EventDetailPage } from './pages/EventDetailPage'
import { HallPage } from './pages/HallPage'
import { MapPage } from './pages/MapPage'
import { MomentDetailPage } from './pages/MomentDetailPage'
import { NewsDetailPage } from './pages/NewsDetailPage'
import { NewsPage } from './pages/NewsPage'
import { OnlineStationPage } from './pages/OnlineStationPage'
import { ProfilePage } from './pages/ProfilePage'
import type { TabKey } from './types'

const tabs: Array<{ key: TabKey; label: string; icon: IconName }> = [
  { key: 'map', label: '活动', icon: 'map' },
  { key: 'hall', label: '神人榜', icon: 'spark' },
  { key: 'news', label: '资讯', icon: 'news' },
  { key: 'community', label: '动态', icon: 'send' },
  { key: 'profile', label: '我的', icon: 'user' },
]

type Route =
  | { name: 'tab'; tab: TabKey }
  | { name: 'event'; id: string }
  | { name: 'moment'; id: string }
  | { name: 'news'; id: string }
  | { name: 'online' }
  | { name: 'contributors' }

const isTabKey = (value: string): value is TabKey => tabs.some((tab) => tab.key === value)

function parseRoute(): Route {
  const value = window.location.hash.replace(/^#\/?/, '')
  if (value.startsWith('event/')) {
    const id = decodeURIComponent(value.slice('event/'.length))
    if (id) return { name: 'event', id }
  }
  if (value.startsWith('moment/')) {
    const id = decodeURIComponent(value.slice('moment/'.length))
    if (id) return { name: 'moment', id }
  }
  if (value.startsWith('news/')) {
    const id = decodeURIComponent(value.slice('news/'.length))
    if (id) return { name: 'news', id }
  }
  if (value === 'online') return { name: 'online' }
  if (value === 'contributors') return { name: 'contributors' }
  if (value === 'activities') return { name: 'tab', tab: 'activities' }
  return { name: 'tab', tab: isTabKey(value) ? value : 'map' }
}

function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute())
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  useEffect(() => {
    const path = window.location.hash || '#map'
    void fetch('/api/v1/traffic/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
      keepalive: true,
    }).catch(() => undefined)
  }, [route])

  const selectTab = (next: TabKey) => {
    setRoute({ name: 'tab', tab: next })
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${next}`)
  }

  return (
    <div className="app">
      <header className="app-topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <img className="brand-logo" src="/logo-mark.png" alt="" />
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
            onClick={(event) => toggleTheme({ x: event.clientX, y: event.clientY })}
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setDrawerOpen(true)}
            aria-label="打开侧边菜单"
            title="打开侧边菜单"
            aria-expanded={drawerOpen}
          >
            <Icon name="menu" size={17} />
          </button>
        </div>
      </header>

      <div
        className={`side-drawer-backdrop${drawerOpen ? ' is-open' : ''}`}
        role="presentation"
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        className={`side-drawer${drawerOpen ? ' is-open' : ''}`}
        aria-label="侧边菜单"
        aria-hidden={!drawerOpen}
      >
        <button
          type="button"
          className="icon-button side-drawer-close"
          onClick={() => setDrawerOpen(false)}
          aria-label="关闭侧边菜单"
        >
          <Icon name="close" size={17} />
        </button>
        <div className="side-drawer-body" />
      </aside>

      <main
        className={`app-main${
          route.name === 'tab' && route.tab === 'map' ? ' app-main--map' : ''
        }`}
      >
        {route.name === 'event' ? (
          <EventDetailPage key={route.id} eventId={route.id} />
        ) : route.name === 'moment' ? (
          <MomentDetailPage key={route.id} momentId={route.id} />
        ) : route.name === 'news' ? (
          <NewsDetailPage key={route.id} newsId={route.id} />
        ) : route.name === 'online' ? (
          <OnlineStationPage />
        ) : route.name === 'contributors' ? (
          <ContributorsPage />
        ) : (
          <>
            {route.tab === 'activities' && <ActivitiesPage />}
            {route.tab === 'hall' && <HallPage />}
            {route.tab === 'map' && <MapPage theme={theme} />}
            {route.tab === 'news' && <NewsPage />}
            {route.tab === 'community' && <CommunityPage />}
            {route.tab === 'profile' && <ProfilePage />}
          </>
        )}
      </main>

      <nav className="app-nav" aria-label="主导航">
        {tabs.map((item) => {
          const active =
            route.name === 'tab' &&
            (route.tab === item.key || (item.key === 'map' && route.tab === 'activities'))
          return (
            <button
              key={item.key}
              type="button"
              className={`nav-item${item.key === 'map' ? ' nav-item--map' : ''}${active ? ' is-active' : ''}`}
              aria-label={item.label}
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
