-- Migration number: 0004
-- Emoji reactions. The old text reaction kinds are copied to emoji rows so
-- existing participation is not lost.

CREATE TABLE IF NOT EXISTS emoji_reactions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_id TEXT NOT NULL REFERENCES moment_entries(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, entry_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_emoji_reactions_entry
  ON emoji_reactions (entry_id, emoji);
CREATE INDEX IF NOT EXISTS idx_emoji_reactions_user
  ON emoji_reactions (user_id);

INSERT OR IGNORE INTO emoji_reactions (user_id, entry_id, emoji, created_at)
SELECT user_id, entry_id,
       CASE kind
         WHEN 'laugh' THEN '🤣'
         WHEN 'iconic' THEN '❤️'
         WHEN 'moved' THEN '🥺'
       END,
       created_at
  FROM reactions
 WHERE kind IN ('laugh', 'iconic', 'moved');
