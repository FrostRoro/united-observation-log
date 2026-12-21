-- Migration number: 0006
-- Fan event group information and user-submitted events waiting for review.

ALTER TABLE events ADD COLUMN group_name TEXT;
ALTER TABLE events ADD COLUMN group_number TEXT;
ALTER TABLE events ADD COLUMN group_link TEXT;

CREATE TABLE IF NOT EXISTS event_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('official', 'fan')),
  mode TEXT NOT NULL CHECK (mode IN ('online', 'offline')),
  city TEXT,
  venue TEXT,
  lat REAL,
  lng REAL,
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  host TEXT NOT NULL DEFAULT '',
  group_name TEXT,
  group_number TEXT,
  group_link TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  review_note TEXT
);

CREATE INDEX IF NOT EXISTS idx_event_submissions_status
  ON event_submissions (status, created_at);
