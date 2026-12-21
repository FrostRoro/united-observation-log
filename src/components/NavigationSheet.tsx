import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { buildNavigationLinks } from '../lib/navigation'
import type { EventLocation } from '../types'

export function NavigationSheet({
  target,
  onClose,
}: {
  target: EventLocation
  onClose: () => void
}) {
  const links = buildNavigationLinks(target)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div className="sheet-layer is-open">
      <div className="sheet-backdrop" onClick={onClose} />
      <section className="profile-sheet nav-sheet" role="dialog" aria-modal="true" aria-label="导航到这里">
        <div className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <p className="page-eyebrow">NAVIGATION</p>
            <h2>导航到这里</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <Icon name="close" size={17} />
          </button>
        </header>
        <p className="nav-target">路线第 1 站 · {target.name}</p>
        <div className="nav-options">
          {links.map((link) => (
            <a
              className="nav-option"
              href={link.href}
              key={link.id}
              target="_blank"
              rel="noreferrer"
              onClick={onClose}
            >
              <span>{link.label}</span>
              <Icon name="chevron" size={16} />
            </a>
          ))}
        </div>
        <button type="button" className="secondary-button nav-cancel" onClick={onClose}>
          取消
        </button>
      </section>
    </div>,
    document.body,
  )
}
