ALTER TABLE events ADD COLUMN cover_url TEXT;
ALTER TABLE event_submissions ADD COLUMN cover_url TEXT;
ALTER TABLE news_posts ADD COLUMN cover_url TEXT;
ALTER TABLE news_posts ADD COLUMN images TEXT NOT NULL DEFAULT '[]';
ALTER TABLE news_submissions ADD COLUMN cover_url TEXT;
ALTER TABLE news_submissions ADD COLUMN images TEXT NOT NULL DEFAULT '[]';
ALTER TABLE moment_entries ADD COLUMN image_url TEXT;
ALTER TABLE moment_submissions ADD COLUMN image_url TEXT;
