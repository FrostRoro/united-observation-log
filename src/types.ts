export type TabKey = 'activities' | 'hall' | 'map' | 'news' | 'profile'

export interface EventItem {
  id: string
  title: string
  category: 'official' | 'fan'
  mode: 'online' | 'offline'
  city: string | null
  venue: string | null
  event_date: string
  start_time: string
  end_time: string
  timezone: string
  host: string
  attendees: number
}

export interface NewsItem {
  id: string
  section: 'activity' | 'community'
  category: string
  title: string
  excerpt: string
  source: string
  official: number
  pinned: number
  published_at: string
}

export interface HallItem {
  id: string
  eventId: string
  title: string
  tag: string
  score: number
  protagonist: string
  protagonistNote: string
  eventTitle: string
  eventDate: string
}
