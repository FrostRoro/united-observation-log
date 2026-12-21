-- Staging-only sample data for testing the map, event detail and hall pages.
-- Do not run this against production unless sample content is intended.

INSERT OR REPLACE INTO events
  (id, title, description, category, mode, city, venue, lat, lng, event_date,
   start_time, end_time, timezone, host, attendees, published, created_at, updated_at)
VALUES
  (
    'demo-event-shanghai',
    '示例活动｜上海观测会',
    '用于测试地图与活动详情的示例活动。' || char(10) || char(10) || '现场会安排观测记录分享、自由交流和合影。',
    'fan', 'offline', '上海', '徐汇滨江', 31.1854, 121.4628, '2026-12-21',
    '14:00', '17:00', 'CST', '神椿市联合观测站', 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'demo-event-beijing',
    '示例活动｜北京观测会',
    '用于测试地图点位与活动详情的第二条示例活动。' || char(10) || char(10) || '欢迎带着自己的观测日志来现场交换。',
    'official', 'offline', '北京', '朝阳公园', 39.9436, 116.4784, '2026-12-27',
    '13:30', '16:30', 'CST', '联合观测日志', 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  );

INSERT OR REPLACE INTO news_posts
  (id, section, category, title, excerpt, body, source, official, pinned, status, published_at, created_at, updated_at)
VALUES
  (
    'demo-news-activity',
    'activity', '活动预告',
    '示例资讯｜上海观测会将在 1 月举行',
    '这是用于测试资讯展示的示例活动预告。',
    '这是用于测试资讯展示的示例活动预告。' || char(10) || char(10) || '活动详情请查看活动页面。',
    '联合观测日志', 1, 1, 'published', '2026-12-20T10:00:00.000Z', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'demo-news-community',
    'community', '同人',
    '示例资讯｜社区观测记录征集',
    '这是用于测试社区动态展示的示例内容。',
    '这是用于测试社区动态展示的示例内容。' || char(10) || char(10) || '欢迎分享你的观测记录。',
    '神椿市联合观测站', 0, 0, 'published', '2026-12-20T11:00:00.000Z', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  );

INSERT OR REPLACE INTO moment_entries
  (id, event_id, author_id, title, detail, protagonist, protagonist_note, tag, score, status, created_at, updated_at)
VALUES
  (
    'demo-moment-1',
    'demo-event-shanghai',
    NULL,
    '示例神人事件｜交换观测笔记',
    '用于测试神人榜列表与详情跳转的示例内容。',
    '', '', '名场面', 4.8, 'published', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  ),
  (
    'demo-moment-2',
    'demo-event-beijing',
    NULL,
    '示例神人事件｜现场大合唱',
    '用于测试神人榜列表展示的第二条示例内容。',
    '', '', '名场面', 4.3, 'published', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  );
