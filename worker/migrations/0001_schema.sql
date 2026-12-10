-- Atlas of Intelligence: core schema
CREATE TABLE IF NOT EXISTS entries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT    NOT NULL UNIQUE,
  title       TEXT    NOT NULL,
  org         TEXT    NOT NULL,
  category    TEXT    NOT NULL CHECK (category IN ('models','research','open-source','creative','agents','infrastructure','policy')),
  year        INTEGER NOT NULL,
  month       INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  summary     TEXT    NOT NULL,
  body        TEXT    NOT NULL,
  tags        TEXT    NOT NULL DEFAULT '[]',
  city        TEXT    NOT NULL,
  country     TEXT    NOT NULL,
  region      TEXT    NOT NULL,
  lat         REAL    NOT NULL,
  lng         REAL    NOT NULL,
  featured    INTEGER NOT NULL DEFAULT 0,
  url         TEXT    NOT NULL,
  votes       INTEGER NOT NULL DEFAULT 0,
  -- Accent-folded, lower-cased text used for search (see shared normaliseSearch).
  search_text TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_entries_category ON entries (category);
CREATE INDEX IF NOT EXISTS idx_entries_date     ON entries (year DESC, month DESC);
CREATE INDEX IF NOT EXISTS idx_entries_votes    ON entries (votes DESC);

-- One vote per anonymised voter per entry per UTC day.
CREATE TABLE IF NOT EXISTS votes (
  entry_id   INTEGER NOT NULL REFERENCES entries (id) ON DELETE CASCADE,
  voter_hash TEXT    NOT NULL,
  day        TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (entry_id, voter_hash, day)
);
