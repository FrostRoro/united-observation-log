-- Migration number: 0012
-- Aggregated, privacy-friendly daily traffic. visitor_hash is a salted hash of
-- IP + user agent + day; raw IP addresses are never stored.

CREATE TABLE IF NOT EXISTS site_traffic (
  day TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  PRIMARY KEY (day, visitor_hash, path)
);

CREATE INDEX IF NOT EXISTS idx_site_traffic_day
  ON site_traffic (day);
