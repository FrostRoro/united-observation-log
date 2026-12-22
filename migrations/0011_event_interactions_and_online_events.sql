-- Migration number: 0011
-- Event-level comments, five-emoji reactions and five-star ratings.
-- Also promotes the three previously static online events to real events so
-- their cards can open the normal event detail page.

CREATE TABLE IF NOT EXISTS event_comments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_event_comments_event
  ON event_comments (event_id, created_at);

CREATE TABLE IF NOT EXISTS event_ratings (
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (event_id, user_id)
);

CREATE TABLE IF NOT EXISTS event_emoji_reactions (
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (event_id, user_id, emoji)
);

INSERT OR IGNORE INTO events
  (id, title, description, category, mode, city, venue, lat, lng, event_date,
   start_time, end_time, timezone, host, attendees, published, created_at, updated_at, character_tag)
VALUES
  (
    'online-vwp',
    'V.W.P 新企划特别放送',
    'V.W.P 新企划特别放送的线上同步观测。',
    'official', 'online', NULL, '线上观测 · 特别放送', NULL, NULL, '2026-12-24',
    '20:00', '22:00', 'CST', '神椿市联合观测站', 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, '综合'
  ),
  (
    'online-kafu',
    '花譜 线上直播同步观测',
    '花譜线上直播的同步观测。',
    'official', 'online', NULL, '线上观测 · 直播间', NULL, NULL, '2026-12-20',
    '19:00', '21:30', 'CST', '神椿市联合观测站', 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, '花譜'
  ),
  (
    'online-fes',
    '神椿音乐节 · 线上同步观测',
    '神椿音乐节的线上同步观测，主舞台放送。',
    'official', 'online', NULL, '线上观测 · 主舞台', NULL, NULL, '2026-10-04',
    '18:00', '22:00', 'CST', '神椿市联合观测站', 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, '综合'
  );
