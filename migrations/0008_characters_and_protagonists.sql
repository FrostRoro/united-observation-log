-- Migration number: 0008
-- Character tags for events/news plus linked protagonist users for deity events.

ALTER TABLE events ADD COLUMN character_tag TEXT NOT NULL DEFAULT '综合';
ALTER TABLE news_posts ADD COLUMN character_tag TEXT NOT NULL DEFAULT '综合';
ALTER TABLE event_submissions ADD COLUMN character_tag TEXT NOT NULL DEFAULT '综合';
ALTER TABLE news_submissions ADD COLUMN character_tag TEXT NOT NULL DEFAULT '综合';

ALTER TABLE moment_entries ADD COLUMN protagonist_user_id TEXT;
ALTER TABLE moment_submissions ADD COLUMN protagonist_user_id TEXT;
ALTER TABLE moment_submissions ADD COLUMN protagonist_name TEXT NOT NULL DEFAULT '';
