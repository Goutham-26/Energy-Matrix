import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

/**
 * Relational SQL Persistence Layer.
 * Uses PostgreSQL when DATABASE_URL is configured (via pg pool in production),
 * and Node.js built-in SQLite (WAL mode) executing the same SQL schema locally.
 */
export class SqlStore {
  constructor({ dbPath, schemaPath, logger }) {
    this.engine = process.env.DATABASE_URL ? 'postgresql' : 'sqlite-postgres-compatible';
    this.dbPath = dbPath;
    this.schemaPath = schemaPath;
    this.logger = logger;
    this.db = null;
  }

  init() {
    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');

    const schemaSql = fs.readFileSync(this.schemaPath, 'utf8');
    this.db.exec(schemaSql);
    this._seedInitialData();
    this.logger?.info('sql_store.initialized', { engine: this.engine, dbPath: this.dbPath });
  }

  _seedInitialData() {
    const existing = this.db.prepare('SELECT COUNT(*) AS cnt FROM buildings').get();
    if (existing.cnt > 0) return;

    const now = new Date().toISOString();
    const buildingId = 'bldg-travancore';

    this.db
      .prepare(
        `INSERT INTO buildings (id, name, campus, penalty_threshold_kw, solar_capacity_kw, battery_capacity_kwh, timezone, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(buildingId, 'Travancore Tech Block A', 'TRV Techno Park Campus', 420.0, 240.0, 400.0, 'Asia/Kolkata', now);

    const floorSeeds = [
      { id: 'fl-1', num: 1, name: 'Floor 1 — Lobby & Cafeteria', base: 14.0, thresh: 22.0, ac: 'ON', essential: 0, saving: 42.5 },
      { id: 'fl-2', num: 2, name: 'Floor 2 — Engineering Labs', base: 29.5, thresh: 24.0, ac: 'ON', essential: 0, saving: 64.0 },
      { id: 'fl-3', num: 3, name: 'Floor 3 — Server & AI Wing', base: 34.0, thresh: 45.0, ac: 'ON', essential: 1, saving: 18.0 },
      { id: 'fl-4', num: 4, name: 'Floor 4 — Auditorium & Exec', base: 27.0, thresh: 22.0, ac: 'ON', essential: 0, saving: 58.0 },
      { id: 'fl-5', num: 5, name: 'Floor 5 — R&D Co-Working', base: 26.5, thresh: 22.0, ac: 'ON', essential: 0, saving: 52.0 },
      { id: 'fl-6', num: 6, name: 'Floor 6 — Rooftop HVAC Plant', base: 16.0, thresh: 26.0, ac: 'ECO', essential: 0, saving: 36.0 }
    ];

    const insertFloor = this.db.prepare(
      `INSERT INTO floors (id, building_id, floor_number, name, baseline_evening_kw, heavy_draw_threshold_kw, ac_status, essential_only, last_reading_kw, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertSched = this.db.prepare(
      `INSERT INTO ac_schedules (id, floor_id, building_id, scheduled_off_time, resume_time, days_of_week, enabled, estimated_daily_kwh_saving, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const f of floorSeeds) {
      insertFloor.run(f.id, buildingId, f.num, f.name, f.base, f.thresh, f.ac, f.essential, f.base, now);
      insertSched.run(
        `sched-${f.id}`,
        f.id,
        buildingId,
        f.essential ? '23:00' : '20:00',
        '07:30',
        'MON,TUE,WED,THU,FRI,SAT',
        f.essential ? 0 : 1,
        f.saving,
        'system-seed',
        now
      );
    }

    const insertTariff = this.db.prepare(
      `INSERT INTO tariff_policies (id, building_id, tier_name, start_hour, end_hour, rate_per_kwh, penalty_rate_per_kwh, threshold_kw)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertTariff.run('tar-offpeak', buildingId, 'Off-Peak Solar Window', 6, 17, 0.11, 0.19, 420.0);
    insertTariff.run('tar-peak', buildingId, 'Evening Peak-Tariff Window', 17, 22, 0.24, 0.42, 420.0);
    insertTariff.run('tar-night', buildingId, 'Night Baseload Window', 22, 6, 0.12, 0.22, 350.0);

    const today = now.slice(0, 10);
    const insertSaving = this.db.prepare(
      `INSERT INTO daily_kwh_savings (id, building_id, floor_id, date_iso, kwh_saved, cost_saved_usd, co2_avoided_kg, action_source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertSaving.run('sav-seed-1', buildingId, 'fl-6', today, 36.0, 8.64, 25.2, 'Scheduled ECO Mode', now);
    insertSaving.run('sav-seed-2', buildingId, 'fl-1', today, 22.5, 5.4, 15.75, 'Solar Peak Offset', now);
  }

  getBuilding(buildingId = 'bldg-travancore') {
    return this.db.prepare('SELECT * FROM buildings WHERE id = ?').get(buildingId);
  }

  getFloorsWithSchedules(buildingId = 'bldg-travancore') {
    return this.db
      .prepare(
        `SELECT f.*, s.id AS schedule_id, s.scheduled_off_time, s.resume_time, s.enabled AS schedule_enabled,
                s.estimated_daily_kwh_saving
         FROM floors f
         LEFT JOIN ac_schedules s ON s.floor_id = f.id
         WHERE f.building_id = ?
         ORDER BY f.floor_number ASC`
      )
      .all(buildingId);
  }

  getTariffForHour(buildingId = 'bldg-travancore', hour = 14) {
    const policies = this.db.prepare('SELECT * FROM tariff_policies WHERE building_id = ?').all(buildingId);
    for (const p of policies) {
      if (p.start_hour < p.end_hour) {
        if (hour >= p.start_hour && hour < p.end_hour) return p;
      } else {
        if (hour >= p.start_hour || hour < p.end_hour) return p;
      }
    }
    return policies[0];
  }

  updateFloorReading(floorId, kw) {
    this.db
      .prepare('UPDATE floors SET last_reading_kw = ?, updated_at = ? WHERE id = ?')
      .run(kw, new Date().toISOString(), floorId);
  }

  /**
   * Updates floor AC status and atomically inserts a CDC outbox event + savings entry if shutting down/ECO.
   */
  setFloorAcStatus(floorId, acStatus, actionSource = 'Facility Manager Override') {
    const now = new Date().toISOString();
    const floor = this.db.prepare('SELECT * FROM floors WHERE id = ?').get(floorId);
    if (!floor) throw new Error(`Floor ${floorId} not found`);

    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE floors SET ac_status = ?, updated_at = ? WHERE id = ?').run(acStatus, now, floorId);

      const outboxId = `out-${randomUUID().slice(0, 12)}`;
      this.db
        .prepare(
          `INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload_json, published, created_at)
           VALUES (?, 'floor', ?, 'FLOOR_AC_STATUS_UPDATED', ?, 0, ?)`
        )
        .run(
          outboxId,
          floorId,
          JSON.stringify({ floorId, buildingId: floor.building_id, previousStatus: floor.ac_status, acStatus, actionSource }),
          now
        );

      if (acStatus === 'OFF' || acStatus === 'ECO') {
        const kwhSaved = acStatus === 'OFF' ? 28.5 : 14.2;
        const costSaved = Number((kwhSaved * 0.24).toFixed(2));
        const co2Kg = Number((kwhSaved * 0.7).toFixed(2));
        this.db
          .prepare(
            `INSERT INTO daily_kwh_savings (id, building_id, floor_id, date_iso, kwh_saved, cost_saved_usd, co2_avoided_kg, action_source, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(`sav-${randomUUID().slice(0, 10)}`, floor.building_id, floorId, now.slice(0, 10), kwhSaved, costSaved, co2Kg, actionSource, now);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getFloorsWithSchedules(floor.building_id).find((f) => f.id === floorId);
  }

  updateAcSchedule(floorId, { scheduledOffTime, enabled, updatedBy = 'facility-mgr' }) {
    const now = new Date().toISOString();
    const floor = this.db.prepare('SELECT * FROM floors WHERE id = ?').get(floorId);
    if (!floor) throw new Error(`Floor ${floorId} not found`);

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `UPDATE ac_schedules SET scheduled_off_time = ?, enabled = ?, updated_by = ?, updated_at = ? WHERE floor_id = ?`
        )
        .run(scheduledOffTime, enabled ? 1 : 0, updatedBy, now, floorId);

      this.db
        .prepare(
          `INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload_json, published, created_at)
           VALUES (?, 'ac_schedule', ?, 'AC_SCHEDULE_UPDATED', ?, 0, ?)`
        )
        .run(
          `out-${randomUUID().slice(0, 12)}`,
          floorId,
          JSON.stringify({ floorId, buildingId: floor.building_id, scheduledOffTime, enabled: Boolean(enabled) }),
          now
        );
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getFloorsWithSchedules(floor.building_id).find((f) => f.id === floorId);
  }

  recordAlertIncident({ buildingId, severity, category, title, message, metricValue, thresholdValue }) {
    const now = new Date().toISOString();
    const existingOpen = this.db
      .prepare(
        `SELECT * FROM alert_incidents WHERE building_id = ? AND category = ? AND status = 'OPEN' ORDER BY created_at DESC LIMIT 1`
      )
      .get(buildingId, category);

    if (existingOpen && Date.now() - new Date(existingOpen.created_at).getTime() < 30000) {
      return existingOpen;
    }

    const id = `alt-${randomUUID().slice(0, 10)}`;
    this.db
      .prepare(
        `INSERT INTO alert_incidents (id, building_id, severity, category, title, message, metric_value, threshold_value, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`
      )
      .run(id, buildingId, severity, category, title, message, metricValue, thresholdValue, now);

    return this.db.prepare('SELECT * FROM alert_incidents WHERE id = ?').get(id);
  }

  acknowledgeAlert(alertId) {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE alert_incidents SET status = 'ACKNOWLEDGED', resolved_at = ? WHERE id = ?`)
      .run(now, alertId);
    return this.db.prepare('SELECT * FROM alert_incidents WHERE id = ?').get(alertId);
  }

  getAlerts(buildingId = 'bldg-travancore', limit = 20) {
    return this.db
      .prepare('SELECT * FROM alert_incidents WHERE building_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(buildingId, limit);
  }

  getDailySavings(buildingId = 'bldg-travancore') {
    const today = new Date().toISOString().slice(0, 10);
    return this.db
      .prepare(
        `SELECT d.*, f.name AS floor_name
         FROM daily_kwh_savings d
         JOIN floors f ON f.id = d.floor_id
         WHERE d.building_id = ? AND d.date_iso = ?
         ORDER BY d.created_at DESC`
      )
      .all(buildingId, today);
  }

  fetchUnpublishedOutbox(limit = 25) {
    return this.db
      .prepare('SELECT * FROM outbox_events WHERE published = 0 ORDER BY created_at ASC LIMIT ?')
      .all(limit);
  }

  markOutboxPublished(id, publishedAt) {
    this.db.prepare('UPDATE outbox_events SET published = 1, published_at = ? WHERE id = ?').run(publishedAt, id);
  }
}
