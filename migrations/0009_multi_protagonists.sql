-- Migration number: 0009
-- A deity event can have several protagonists, including users who claim it.

CREATE TABLE IF NOT EXISTS moment_protagonists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id TEXT NOT NULL,
  user_id TEXT,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_moment_protagonists_user
  ON moment_protagonists (entry_id, user_id)
  WHERE user_id IS NOT NULL;

INSERT OR IGNORE INTO moment_protagonists (entry_id, user_id, name, created_at)
SELECT id, protagonist_user_id, protagonist, COALESCE(created_at, CURRENT_TIMESTAMP)
  FROM moment_entries
 WHERE protagonist_user_id IS NOT NULL OR TRIM(protagonist) <> '';

ALTER TABLE moment_submissions ADD COLUMN protagonists TEXT NOT NULL DEFAULT '[]';
