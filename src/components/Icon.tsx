import type { ReactNode } from 'react'

export type IconName =
  | 'calendar'
  | 'orbit'
  | 'spark'
  | 'map'
  | 'news'
  | 'user'
  | 'lock'
  | 'sun'
  | 'moon'
  | 'logout'
  | 'plus'
  | 'check'
  | 'close'
  | 'shield'
  | 'edit'
  | 'back'
  | 'list'
  | 'menu'
  | 'chevron'
  | 'clock'
  | 'pin'
  | 'minus'
  | 'star'
  | 'share'
  | 'send'
  | 'signal'
  | 'trash'

const icons: Record<IconName, ReactNode> = {
  calendar: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="3" />
      <path d="M7.5 3.5v4M16.5 3.5v4M3.5 10h17" />
      <path d="M8 14h2M14 14h2M8 17h2" />
    </>
  ),
  orbit: (
    <>
      <circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="12" rx="9" ry="4.4" transform="rotate(-28 12 12)" />
      <ellipse cx="12" cy="12" rx="9" ry="4.4" transform="rotate(32 12 12)" />
    </>
  ),
  spark: (
    <>
      <path d="M12 3.5l2.1 6.4 6.4 2.1-6.4 2.1-2.1 6.4-2.1-6.4L3.5 12l6.4-2.1L12 3.5Z" />
      <path d="M19.2 3.8v2.4M18 5h2.4" />
    </>
  ),
  map: (
    <>
      <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2v-13Z" />
      <path d="M9 4.5v13M15 6.5v13" />
    </>
  ),
  news: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="3" />
      <path d="M8 9h8M8 13h8M8 16h5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M4.5 20c.5-3.6 3.3-5.7 7.5-5.7s7 2.1 7.5 5.7" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="3" />
      <path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10M12 14v2.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </>
  ),
  moon: (
    <>
      <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4a8.5 8.5 0 1 0 11.2 11.2Z" />
    </>
  ),
  logout: (
    <>
      <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
      <path d="M9 12h11M16 8l4 4-4 4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.2 4L19 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  shield: (
    <>
      <path d="M12 3l7 2.7v5.6c0 4.3-2.8 7.6-7 9.4-4.2-1.8-7-5.1-7-9.4V5.7L12 3Z" />
      <path d="M8.7 12l2.1 2.1 4.4-4.4" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
      <path d="M13.5 6.5l3 3" />
    </>
  ),
  back: (
    <>
      <path d="M14.5 5.5L8 12l6.5 6.5" />
      <path d="M8 12h11" />
    </>
  ),
  menu: (
    <>
      <path d="M5 8h14M5 12h14M5 16h14" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  chevron: <path d="M9 5.5l6.5 6.5L9 18.5" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s7-5.8 7-11a7 7 0 1 0-14 0c0 5.2 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  star: <path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 5.9L12 17.1 6.7 20l1.1-5.9L3.4 9.8l6-.8L12 3.5Z" />,
  share: (
    <>
      <path d="M12 15V3.5M8 7.5l4-4 4 4" />
      <path d="M5 12.5v5.7A2.3 2.3 0 0 0 7.3 20h9.4a2.3 2.3 0 0 0 2.3-2.3v-5.7" />
    </>
  ),
  send: <path d="M21 3.5L10.2 14.3M21 3.5l-6.7 17-4.1-6.2-6.2-4.1L21 3.5Z" />,
  trash: (
    <>
      <path d="M4 7h16M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  signal: (
    <>
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
      <path d="M7.5 8a6.4 6.4 0 0 0 0 8M16.5 8a6.4 6.4 0 0 1 0 8M4.8 5.3a10.3 10.3 0 0 0 0 13.4M19.2 5.3a10.3 10.3 0 0 1 0 13.4" />
    </>
  ),
}

export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName
  size?: number
  className?: string
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  )
}
