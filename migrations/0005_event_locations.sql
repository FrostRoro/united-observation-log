-- Migration number: 0005
-- Multiple check-in points per event. The first point is the primary point used
-- by the main map; all points are available on the event detail page.

CREATE TABLE IF NOT EXISTS event_locations (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_event_locations_event
  ON event_locations (event_id, is_primary DESC, sort_order ASC);

INSERT OR IGNORE INTO event_locations (id, event_id, name, lat, lng, sort_order, is_primary, created_at)
SELECT 'loc-' || id,
       id,
       COALESCE(NULLIF(venue, ''), NULLIF(city, ''), '活动地点'),
       lat,
       lng,
       0,
       1,
       created_at
  FROM events
 WHERE lat IS NOT NULL
   AND lng IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM event_locations el WHERE el.event_id = events.id
   );
