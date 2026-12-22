-- Migration number: 0013
-- Content authorship for main-site edit/delete permissions.
-- Existing rows keep NULL author_id and remain manageable by admins/moderators.

ALTER TABLE events ADD COLUMN author_id TEXT;
ALTER TABLE news_posts ADD COLUMN author_id TEXT;

CREATE INDEX IF NOT EXISTS idx_events_author ON events (author_id);
CREATE INDEX IF NOT EXISTS idx_news_author ON news_posts (author_id);
