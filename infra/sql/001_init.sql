-- VoltPulse Polyglot Persistence: Relational SQL Schema
-- Compatible with PostgreSQL 16+ and Node.js embedded SQLite (for local zero-docker runs)

CREATE TABLE IF NOT EXISTS buildings (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  campus TEXT NOT NULL,
  penalty_threshold_kw REAL NOT NULL DEFAULT 420.0,
  solar_capacity_kw REAL NOT NULL DEFAULT 240.0,
  battery_capacity_kwh REAL NOT NULL DEFAULT 400.0,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS floors (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL,
  floor_number INTEGER NOT NULL,
  name TEXT NOT NULL,
  baseline_evening_kw REAL NOT NULL DEFAULT 15.0,
  heavy_draw_threshold_kw REAL NOT NULL DEFAULT 22.0,
  ac_status TEXT NOT NULL DEFAULT 'ON',
  essential_only INTEGER NOT NULL DEFAULT 0,
  last_reading_kw REAL NOT NULL DEFAULT 0.0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (building_id) REFERENCES buildings(id)
);

CREATE TABLE IF NOT EXISTS ac_schedules (
  id TEXT PRIMARY KEY,
  floor_id TEXT NOT NULL,
  building_id TEXT NOT NULL,
  scheduled_off_time TEXT NOT NULL DEFAULT '20:00',
  resume_time TEXT NOT NULL DEFAULT '07:30',
  days_of_week TEXT NOT NULL DEFAULT 'MON,TUE,WED,THU,FRI,SAT',
  enabled INTEGER NOT NULL DEFAULT 1,
  estimated_daily_kwh_saving REAL NOT NULL DEFAULT 48.0,
  updated_by TEXT NOT NULL DEFAULT 'facility-mgr',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (floor_id) REFERENCES floors(id),
  FOREIGN KEY (building_id) REFERENCES buildings(id)
);

CREATE TABLE IF NOT EXISTS daily_kwh_savings (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL,
  floor_id TEXT NOT NULL,
  date_iso TEXT NOT NULL,
  kwh_saved REAL NOT NULL,
  cost_saved_usd REAL NOT NULL,
  co2_avoided_kg REAL NOT NULL,
  action_source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (building_id) REFERENCES buildings(id),
  FOREIGN KEY (floor_id) REFERENCES floors(id)
);

CREATE TABLE IF NOT EXISTS tariff_policies (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL,
  tier_name TEXT NOT NULL,
  start_hour INTEGER NOT NULL,
  end_hour INTEGER NOT NULL,
  rate_per_kwh REAL NOT NULL,
  penalty_rate_per_kwh REAL NOT NULL,
  threshold_kw REAL NOT NULL,
  FOREIGN KEY (building_id) REFERENCES buildings(id)
);

CREATE TABLE IF NOT EXISTS alert_incidents (
  id TEXT PRIMARY KEY,
  building_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  metric_value REAL NOT NULL,
  threshold_value REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

-- Transactional Outbox table for Debezium / CDC Event Streaming
CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  published_at TEXT
);
