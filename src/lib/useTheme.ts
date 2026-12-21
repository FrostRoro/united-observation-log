import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'dark' | 'light'

type ThemeOrigin = { x: number; y: number }

interface ViewTransition {
  ready: Promise<void>
  finished: Promise<void>
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransition
}

const STORAGE_KEY = 'unitedobs-theme'

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // localStorage can be unavailable in private browsing.
  }
  return 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => initialTheme())

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      // Ignore storage failures.
    }
  }, [theme])

  const applyTheme = (next: Theme) => {
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage failures.
    }
    setTheme(next)
  }

  const toggleTheme = (origin?: ThemeOrigin) => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as ViewTransitionDocument

    if (reduceMotion) {
      applyTheme(next)
      return
    }

    const x = origin?.x ?? window.innerWidth / 2
    const y = origin?.y ?? window.innerHeight / 2
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    if (!doc.startViewTransition) {
      const existing = document.getElementById('theme-wipe')
      existing?.remove()
      const overlay = document.createElement('div')
      overlay.id = 'theme-wipe'
      overlay.setAttribute('aria-hidden', 'true')
      overlay.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:99999',
        'pointer-events:none',
        `background:${
          next === 'dark'
            ? 'radial-gradient(90% 38% at 50% 0%, rgba(47,100,158,0.26), transparent 75%), linear-gradient(180deg,#0a1425 0%,#070d19 58%,#050912 100%)'
            : 'radial-gradient(90% 38% at 50% 0%, rgba(126,184,240,0.28), transparent 75%), linear-gradient(180deg,#f9fbff 0%,#eff4fb 58%,#e9eff7 100%)'
        }`,
        `clip-path:circle(0px at ${x}px ${y}px)`,
        'transition:clip-path 520ms cubic-bezier(0.16,1,0.3,1)',
      ].join(';')
      document.body.appendChild(overlay)
      requestAnimationFrame(() => {
        overlay.style.clipPath = `circle(${radius}px at ${x}px ${y}px)`
      })
      window.setTimeout(() => {
        applyTheme(next)
        overlay.style.transition = 'opacity 180ms ease'
        overlay.style.opacity = '0'
        window.setTimeout(() => overlay.remove(), 200)
      }, 500)
      return
    }

    try {
      const transition = doc.startViewTransition(() => {
        flushSync(() => applyTheme(next))
      })
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${radius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 560,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              pseudoElement: '::view-transition-new(root)',
            } as KeyframeAnimationOptions & { pseudoElement: string },
          )
        })
        .catch(() => {
          // The browser may cancel the transition when the page navigates.
        })
    } catch {
      applyTheme(next)
    }
  }

  return { theme, toggleTheme }
}
