-- Migration number: 0010
-- Event check-ins. One check-in per user per event; user check-in history is
-- rendered as a map on the profile page.

CREATE TABLE IF NOT EXISTS event_checkins (
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_checkins_user
  ON event_checkins (user_id, created_at);
