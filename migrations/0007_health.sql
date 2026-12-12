-- Web vitals, JavaScript errors and uptime checks are small, append-only rows.
CREATE TABLE health_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL,
  kind TEXT NOT NULL, -- 'vital' | 'error' | 'uptime'
  ts INTEGER NOT NULL,
  name TEXT, -- metric name (LCP/INP/CLS) or error name or uptime check name
  value INTEGER, -- milliseconds or 0/1 for uptime up/down
  path TEXT,
  meta TEXT
);
CREATE INDEX health_site_kind_ts ON health_events (site_id, kind, ts);

-- User-defined alert rules for uptime monitors.
CREATE TABLE alert_rules (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'uptime', -- 'uptime' | 'error-rate'
  threshold INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX alert_rules_site ON alert_rules (site_id);

-- Uptime monitors: name, URL and how often the server pings them.
CREATE TABLE uptime_checks (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  interval_seconds INTEGER NOT NULL DEFAULT 300,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX uptime_checks_site ON uptime_checks (site_id);
