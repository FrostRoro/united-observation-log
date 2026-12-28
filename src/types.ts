export type TabKey = 'activities' | 'hall' | 'map' | 'news' | 'community' | 'profile'

export type UserRole = 'user' | 'moderator' | 'admin'

export interface User {
  uid: string
  displayName: string
  email: string | null
  emailVerified: boolean
  avatarUrl: string | null
  role: UserRole
  createdAt: string
}

export interface Identity {
  provider: string
  email: string | null
  createdAt: string
}

export interface EventItem {
  id: string
  title: string
  description?: string
  category: 'official' | 'fan'
  mode: 'online' | 'offline'
  city: string | null
  venue: string | null
  lat?: number | null
  lng?: number | null
  event_date: string
  start_time: string
  end_time: string
  timezone: string
  host: string
  attendees: number
  group_name?: string | null
  group_number?: string | null
  group_link?: string | null
  character_tag?: string
  cover_url?: string | null
  checkedIn?: boolean
}

export interface EventLocation {
  id: string
  name: string
  lat: number
  lng: number
  sortOrder?: number
  isPrimary: boolean
}

export interface GeoPoint {
  lat: number
  lng: number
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
  character_tag?: string
  cover_url?: string | null
  images?: string
}

export interface NewsDetail extends NewsItem {
  body: string
  author_id?: string | null
  authorDisplayName?: string | null
  authorAvatarUrl?: string | null
}

export interface EventInteractionData {
  comments: MomentComment[]
  ratingCount: number
  ratingAverage: number | null
  myRating: number | null
  emojiCounts: Record<string, number>
  myEmojis: string[]
  emojiOptions: string[]
  reactionCount: number
  viewer?: Viewer | null
}

export interface MomentComment {
  id: string
  body: string
  createdAt: string
  userName: string
  userUid: string
}

export interface Viewer {
  id?: string
  uid: string
  displayName: string
}

export interface HallItem {
  id: string
  eventId: string
  title: string
  tag: string
  score: number
  protagonist: string
  protagonistCount?: number
  protagonistNote: string
  eventTitle: string
  eventDate: string
  imageUrl?: string | null
  createdAt?: string
  ratingCount?: number
  ratingAverage?: number | null
  reactionCount?: number
  commentCount?: number
  emojiCounts?: Record<string, number>
  topEmojis?: string[]
  myEmojis?: string[]
}

export interface MomentProtagonist {
  userId: string | null
  uid: string | null
  displayName: string
  name: string
}

export interface HallSummary {
  id: string
  title: string
  tag: string
  score: number
  eventTitle: string
  eventDate: string
}

export interface MomentDetail extends HallSummary {
  imageUrl?: string | null
  detail: string
  protagonist: string
  protagonistNote: string
  protagonists?: MomentProtagonist[]
  createdAt: string
  eventId: string
  eventMode: 'online' | 'offline'
  eventCity: string | null
  eventVenue: string | null
  eventCategory: 'official' | 'fan'
  eventDescription: string
  eventLat: number | null
  eventLng: number | null
  comments?: MomentComment[]
  myRating?: number | null
  viewer?: Viewer | null
  ratingCount?: number
  ratingAverage?: number | null
  reactionCount?: number
  commentCount?: number
  emojiCounts?: Record<string, number>
  topEmojis?: string[]
  myEmojis?: string[]
  emojiOptions?: string[]
  defaultEmojis?: string[]
  canManage?: boolean
}

export interface MyMomentSubmission {
  id: string
  eventId: string
  title: string
  body: string
  tag: string
  anonymous: number
  status: 'pending' | 'approved' | 'rejected'
  reviewNote: string | null
  createdAt: string
  eventTitle?: string
}

export interface MyNewsSubmission {
  id: string
  category: string
  title: string
  body: string
  status: 'pending' | 'approved' | 'rejected'
  reviewNote: string | null
  createdAt: string
}

export interface MyEventSubmission {
  id: string
  category: 'official' | 'fan'
  mode: 'online' | 'offline'
  title: string
  eventDate: string
  city: string | null
  venue: string | null
  status: string
  reviewNote?: string | null
  createdAt: string
}

export interface MySubmissions {
  moment: MyMomentSubmission[]
  news: MyNewsSubmission[]
  event: MyEventSubmission[]
}

export interface MyStats {
  ratings: number
  comments: number
  moments: number
  news: number
  events: number
  checkins: number
}

export interface CheckinItem {
  eventId: string
  title: string
  eventDate: string
  mode: 'online' | 'offline'
  city: string | null
  venue: string | null
  locationName: string | null
  lat: number | null
  lng: number | null
  checkedAt: string
}

export interface AdminEventItem {
  id: string
  title: string
  description: string
  category: 'official' | 'fan'
  mode: 'online' | 'offline'
  city: string | null
  venue: string | null
  event_date: string
  start_time: string
  end_time: string
  host: string
  published: number
  created_at: string
  group_name?: string | null
  group_number?: string | null
  group_link?: string | null
  character_tag?: string
}

export interface AdminNewsItem {
  id: string
  section: 'activity' | 'community'
  category: string
  title: string
  excerpt: string
  body: string
  source: string
  official: number
  pinned: number
  status: string
  published_at: string
  created_at: string
  character_tag?: string
}

export interface MomentSubmissionItem {
  id: string
  user_id: string
  event_id: string
  title: string
  body: string
  tag: string
  anonymous: number
  status: string
  protagonist_user_id?: string | null
  protagonist_name?: string
  protagonists?: string
  image_url?: string | null
  created_at: string
  eventTitle: string
  userName: string
}

export interface NewsSubmissionItem {
  id: string
  user_id: string
  category: string
  title: string
  body: string
  status: string
  character_tag?: string
  cover_url?: string | null
  images?: string
  created_at: string
  userName: string
}

export interface EventSubmissionItem {
  id: string
  user_id: string
  title: string
  description: string
  category: 'official' | 'fan'
  mode: 'online' | 'offline'
  city: string | null
  venue: string | null
  lat: number | null
  lng: number | null
  event_date: string
  start_time: string
  end_time: string
  host: string
  group_name: string | null
  group_number: string | null
  group_link: string | null
  character_tag?: string
  cover_url?: string | null
  status: string
  created_at: string
  userName: string
}

export interface AdminOverviewCounts {
  events: number
  news: number
  moments: number
  pendingMoments: number
  pendingNews: number
  pendingEvents: number
  users: number
}

export interface AdminTrafficDay {
  date: string
  views: number
  visitors: number
}

export interface AdminTraffic {
  today: { date: string; views: number; visitors: number }
  days: AdminTrafficDay[]
  total: { views: number; visitors: number }
}

export interface AdminUserItem {
  uid: string
  displayName: string
  email: string | null
  role: UserRole
  status: string
  createdAt: string
}
