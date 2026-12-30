-- Migration number: 0018
-- X 官方账号抓取名单：由管理后台“抓取账号”页面维护，scripts/x-fetch.mjs 读取启用账号。

CREATE TABLE IF NOT EXISTS x_ingest_accounts (
  username TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_x_ingest_accounts_enabled
  ON x_ingest_accounts (enabled, username);

INSERT OR IGNORE INTO x_ingest_accounts (username, display_name, enabled, created_at, updated_at) VALUES
  ('kamitsubaki_jp', 'KAMITSUBAKI STUDIO', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('srd_kamitsubaki', '神椿物語研究開発部', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('uc_kamitsubaki', '神椿市復興課', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('anm_kamitsubaki', 'TVアニメ「神椿市建設中。」', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('vwp_virtual', 'V.W.P', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('kamitsubaki_eng', 'KAMITSUBAKI STUDIO English', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('koko_info0', '幸祜', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('kaf_info', '花譜', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rim_staff', '理芽', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('harusaruhi_info', '春猿火', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('isekai_info', 'ヰ世界情緒', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('asu_virtual', '明透', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('bema_virtual', 'BEMA', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('qurux2_flower', '', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ciel_staff51', 'CIEL', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('sooda_oda', 'Sooda', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('kuusou_virtual', '', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('girls_rev_pj', '少女革命計画', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('orihime_gr', '御莉姫', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('kakyoin_gr', '佳鏡院', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('garasumiya_gr', '硝子宮', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hinageshi_gr', '', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mikoto_gr', '美古途', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('yunagi_gr', '夕凪機', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('info_kanzaki', '神崎', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('guiano_info', 'Guiano', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('valis_chino', 'CHINO', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('valis_vitte', 'VITTE', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('valis_rara', 'RARA', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('valis_neffy', 'NEFFY', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('valis_myu', 'MYU', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('empty_old_city', 'Empty old City', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dust_cell', 'DUSTCELL', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('piedpiper2045', 'PIEDPIPER', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('findmestore', 'FINDME STORE', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
