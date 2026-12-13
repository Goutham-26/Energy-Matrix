import http from 'node:http';
import { URL } from 'node:url';
import { MFE_REGISTRY, TOPICS } from '../../../packages/shared-types/src/index.mjs';
import { createCoreRuntime, analyzeEnergyCsv } from '../../core-backend/src/index.mjs';
import { CacheManager } from './cache/cache-manager.mjs';
import { createGraphqlExecutor } from './graphql/executor.mjs';

export function createBffService(core) {
  const cache = new CacheManager({
    eventBus: core.eventBus,
    observability: core.observability,
    defaultTtlMs: 3500
  });

  const service = {
    core,
    cache,

    async getDashboardBundle(buildingId = 'bldg-travancore') {
      const { value, hit, latencyMs } = await cache.getOrLoad(`dashboard:${buildingId}`, async () => {
        const history = await core.nosqlStore.findLatest('telemetry_readings', 20, (d) => d.buildingId === buildingId);
        const telemetry = history[0] || (await core.energyEngine.tick({ publish: false }));
        const alerts = core.sqlStore.getAlerts(buildingId, 20).map(mapAlertRow);
        const savings = core.sqlStore.getDailySavings(buildingId).map(mapSavingRow);

        const totalKwhSavedToday = Number(savings.reduce((s, x) => s + x.kwhSaved, 0).toFixed(1));
        const totalCostSavedToday = Number(savings.reduce((s, x) => s + x.costSavedUsd, 0).toFixed(2));

        return {
          telemetry,
          history: [...history].reverse(),
          alerts,
          savings,
          totalKwhSavedToday,
          totalCostSavedToday,
          simulatedHour: core.energyEngine.simulatedHour
        };
      });

      return {
        ...value,
        cacheMeta: {
          hit,
          backend: cache.backend,
          latencyMs,
          ttlSeconds: 3.5
        }
      };
    },

    async getPeakAlerts(buildingId = 'bldg-travancore') {
      const { value } = await cache.getOrLoad(`alerts:${buildingId}`, async () =>
        core.sqlStore.getAlerts(buildingId, 25).map(mapAlertRow)
      );
      return value;
    },

    async getAfterHoursFloors(buildingId = 'bldg-travancore') {
      const bundle = await this.getDashboardBundle(buildingId);
      return bundle.telemetry.floorLoads;
    },

    async setFloorAcStatus(floorId, acStatus) {
      if (!['ON', 'ECO', 'OFF'].includes(acStatus)) {
        throw new Error('acStatus must be ON, ECO, or OFF');
      }
      core.sqlStore.setFloorAcStatus(floorId, acStatus, 'Facility Manager Action');
      cache.invalidatePrefix('dashboard:');
      cache.invalidatePrefix('alerts:');
      await core.cdcProcessor.pollOnce();
      const snapshot = await core.energyEngine.tick({ publish: true });
      return snapshot.floorLoads.find((f) => f.floorId === floorId);
    },

    async scheduleAcShutdown(floorId, { scheduledOffTime, enabled }) {
      core.sqlStore.updateAcSchedule(floorId, { scheduledOffTime, enabled });
      cache.invalidatePrefix('dashboard:');
      await core.cdcProcessor.pollOnce();
      const snapshot = await core.energyEngine.tick({ publish: true });
      return snapshot.floorLoads.find((f) => f.floorId === floorId);
    },

    async trimNonEssentialLoads(buildingId = 'bldg-travancore') {
      cache.invalidatePrefix('dashboard:');
      cache.invalidatePrefix('alerts:');
      const snapshot = await core.energyEngine.trimNonEssentialLoads(buildingId);
      await core.cdcProcessor.pollOnce();
      return snapshot;
    },

    async acknowledgeAlert(alertId) {
      const row = core.sqlStore.acknowledgeAlert(alertId);
      cache.invalidatePrefix('dashboard:');
      cache.invalidatePrefix('alerts:');
      return row ? mapAlertRow(row) : null;
    },

    async triggerPeakSpikeDemo() {
      cache.invalidatePrefix('dashboard:');
      cache.invalidatePrefix('alerts:');
      return core.energyEngine.triggerPeakSpikeDemo();
    },

    async setSimulatedHour(hour) {
      cache.invalidatePrefix('dashboard:');
      return core.energyEngine.setSimulatedHour(hour);
    },

    async simulateObservabilityFault(degraded = true) {
      core.observability.updateHealth('nosqlStore', {
        status: degraded ? 'DEGRADED' : 'UP',
        engine: core.nosqlStore.engine,
        note: degraded ? 'Simulated IoT telemetry packet lag > 450ms' : 'Recovered nominal latency'
      });
      await core.eventBus.publish(
        TOPICS.SYSTEM_OBSERVABILITY,
        { component: 'nosqlStore', status: degraded ? 'DEGRADED' : 'UP' },
        { source: 'observability-watchdog' }
      );
      return core.observability.getSnapshot();
    },

    async analyzeCsvUpload({ fileName, csvText }) {
      const building = core.sqlStore.getBuilding('bldg-travancore');
      const tariff = core.sqlStore.getTariffForHour('bldg-travancore', 20);
      const report = analyzeEnergyCsv(csvText, {
        fileName: fileName || 'campus-meter.csv',
        penaltyThresholdKw: building?.penalty_threshold_kw || 420,
        tariffRatePerKwh: tariff?.rate_per_kwh ?? 0
      });

      await core.nosqlStore.insert('csv_imports', report);
      cache.set('csv:latest', report, 60000);
      await core.eventBus.publish(
        TOPICS.CSV_ANALYZED,
        {
          reportId: report.id,
          fileName: report.fileName,
          rowCount: report.rowCount,
          peakLoadKw: report.summary.peakLoadKw,
          penaltyBreachCount: report.summary.penaltyBreachCount
        },
        { key: report.id, source: 'csv-ingestion-api' }
      );
      core.observability.info('csv.analyzed', {
        reportId: report.id,
        fileName: report.fileName,
        rows: report.rowCount
      });
      return report;
    },

    async getLatestCsvReport() {
      const { value } = await cache.getOrLoad('csv:latest', async () => {
        const docs = await core.nosqlStore.findLatest('csv_imports', 1);
        return docs[0] || null;
      }, 30000);
      return value;
    },

    async applyCsvRecommendations(buildingId = 'bldg-travancore') {
      const floors = core.sqlStore.getFloorsWithSchedules(buildingId);
      const updatedFloors = [];
      for (const f of floors) {
        if (!f.essential_only) {
          const updated = core.sqlStore.updateAcSchedule(f.id, {
            scheduledOffTime: '20:00',
            enabled: true,
            updatedBy: 'csv-advisor'
          });
          updatedFloors.push(updated);
        }
      }
      cache.invalidatePrefix('dashboard:');
      await core.cdcProcessor.pollOnce();
      const snapshot = await core.energyEngine.tick({ publish: true });
      return { updatedCount: updatedFloors.length, telemetry: snapshot };
    }
  };

  // Invalidate dashboard cache whenever fresh live telemetry arrives
  core.eventBus.subscribe(TOPICS.TELEMETRY_LIVE, () => {
    cache.invalidate('dashboard:bldg-travancore');
  });

  return service;
}

function mapAlertRow(r) {
  return {
    id: r.id,
    buildingId: r.building_id,
    severity: r.severity,
    category: r.category,
    title: r.title,
    message: r.message,
    metricValue: r.metric_value,
    thresholdValue: r.threshold_value,
    status: r.status,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at
  };
}

function mapSavingRow(r) {
  return {
    id: r.id,
    floorId: r.floor_id,
    floorName: r.floor_name,
    dateIso: r.date_iso,
    kwhSaved: r.kwh_saved,
    costSavedUsd: r.cost_saved_usd,
    co2AvoidedKg: r.co2_avoided_kg,
    actionSource: r.action_source,
    createdAt: r.created_at
  };
}

export function createBffServer(options = {}) {
  const core = options.core || createCoreRuntime(options.coreOptions);
  const bff = createBffService(core);
  const graphql = createGraphqlExecutor(bff);
  const sseClients = new Set();

  // Push live Event Bus messages to connected SSE clients
  const broadcastSse = (eventType, data) => {
    const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  core.eventBus.subscribe(TOPICS.TELEMETRY_LIVE, (env) => broadcastSse('telemetry', env.payload));
  core.eventBus.subscribe(TOPICS.PEAK_TARIFF_ALERTS, (env) => broadcastSse('peak_alert', env.payload));
  core.eventBus.subscribe(TOPICS.CDC_FLOOR_CHANGES, (env) => broadcastSse('cdc_event', env));
  core.eventBus.subscribe(TOPICS.CDC_SCHEDULE_CHANGES, (env) => broadcastSse('cdc_event', env));
  core.eventBus.subscribe(TOPICS.SYSTEM_OBSERVABILITY, (env) => broadcastSse('system_alert', env.payload));

  const server = http.createServer(async (req, res) => {
    const reqStart = performance.now();
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-MFE-Origin');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Real-time SSE stream
    if (req.method === 'GET' && url.pathname === '/api/v1/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive'
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ connectedAt: new Date().toISOString() })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    try {
      core.observability.incCounter('http_requests_total');

      if (req.method === 'GET' && url.pathname === '/health') {
        return sendJson(res, 200, {
          status: 'UP',
          service: 'voltpulse-bff',
          sqlEngine: core.sqlStore.engine,
          nosqlEngine: core.nosqlStore.engine,
          cacheBackend: bff.cache.backend,
          eventBusMode: core.eventBus.mode
        });
      }

      if (req.method === 'GET' && url.pathname === '/metrics') {
        const cacheStats = bff.cache.getMetrics();
        const busStats = core.eventBus.getMetrics();
        const text = core.observability.toPrometheusText({
          cache_hits_total: cacheStats.hits,
          cache_misses_total: cacheStats.misses,
          cache_hit_rate_pct: cacheStats.hitRatePct,
          eventbus_published_total: busStats.publishedCount,
          cdc_events_processed_total: busStats.cdcEventsProcessed,
          sse_clients_active: sseClients.size
        });
        res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4' });
        res.end(text);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/mfe/manifest') {
        return sendJson(res, 200, { shellVersion: '1.0.0', microFrontends: MFE_REGISTRY });
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/dashboard') {
        const bundle = await bff.getDashboardBundle();
        res.setHeader('X-Cache', bundle.cacheMeta.hit ? 'HIT' : 'MISS');
        res.setHeader('X-Cache-Backend', bundle.cacheMeta.backend);
        res.setHeader('X-Cache-Latency-Ms', String(bundle.cacheMeta.latencyMs));
        return sendJson(res, 200, bundle);
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/telemetry/live') {
        const bundle = await bff.getDashboardBundle();
        res.setHeader('X-Cache', bundle.cacheMeta.hit ? 'HIT' : 'MISS');
        return sendJson(res, 200, bundle.telemetry);
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/alerts/peak') {
        const alerts = await bff.getPeakAlerts();
        return sendJson(res, 200, { alerts });
      }

      const ackMatch = url.pathname.match(/^\/api\/v1\/alerts\/([^/]+)\/ack$/);
      if (req.method === 'POST' && ackMatch) {
        const alert = await bff.acknowledgeAlert(ackMatch[1]);
        return sendJson(res, 200, { alert });
      }

      if (req.method === 'POST' && url.pathname === '/api/v1/loads/trim') {
        const telemetry = await bff.trimNonEssentialLoads();
        return sendJson(res, 200, { telemetry });
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/floors/after-hours') {
        const floors = await bff.getAfterHoursFloors();
        return sendJson(res, 200, { floors });
      }

      const acStatusMatch = url.pathname.match(/^\/api\/v1\/floors\/([^/]+)\/ac-status$/);
      if (req.method === 'POST' && acStatusMatch) {
        const body = await readJsonBody(req);
        const floor = await bff.setFloorAcStatus(acStatusMatch[1], body.acStatus);
        return sendJson(res, 200, { floor });
      }

      const acSchedMatch = url.pathname.match(/^\/api\/v1\/floors\/([^/]+)\/ac-schedule$/);
      if (req.method === 'PUT' && acSchedMatch) {
        const body = await readJsonBody(req);
        const floor = await bff.scheduleAcShutdown(acSchedMatch[1], {
          scheduledOffTime: body.scheduledOffTime || '20:00',
          enabled: body.enabled ?? true
        });
        return sendJson(res, 200, { floor });
      }

      if (req.method === 'POST' && url.pathname === '/api/v1/demo/spike') {
        const telemetry = await bff.triggerPeakSpikeDemo();
        return sendJson(res, 200, { telemetry });
      }

      if (req.method === 'POST' && url.pathname === '/api/v1/demo/hour') {
        const body = await readJsonBody(req);
        const telemetry = await bff.setSimulatedHour(body.hour);
        return sendJson(res, 200, { telemetry });
      }

      if (req.method === 'POST' && url.pathname === '/api/v1/demo/fault') {
        const body = await readJsonBody(req);
        const snapshot = await bff.simulateObservabilityFault(Boolean(body.degraded));
        return sendJson(res, 200, snapshot);
      }

      if (req.method === 'POST' && url.pathname === '/api/v1/csv/analyze') {
        const body = await readJsonBody(req);
        const report = await bff.analyzeCsvUpload({
          fileName: body.fileName,
          csvText: body.csvText
        });
        return sendJson(res, 200, { report });
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/csv/latest') {
        const report = await bff.getLatestCsvReport();
        return sendJson(res, 200, { report });
      }

      if (req.method === 'POST' && url.pathname === '/api/v1/csv/apply-recommendations') {
        const result = await bff.applyCsvRecommendations();
        return sendJson(res, 200, result);
      }

      if (req.method === 'GET' && url.pathname === '/api/v1/system/observability') {
        const cdcEvents = await core.nosqlStore.findLatest('cdc_event_log', 12);
        return sendJson(res, 200, {
          observability: core.observability.getSnapshot(),
          cache: bff.cache.getMetrics(),
          eventBus: core.eventBus.getMetrics(),
          recentEvents: core.eventBus.getRecentEvents(null, 15),
          recentCdcEvents: cdcEvents,
          polyglot: {
            sqlEngine: core.sqlStore.engine,
            nosqlEngine: core.nosqlStore.engine,
            telemetryDocsCount: await core.nosqlStore.count('telemetry_readings'),
            cdcDocsCount: await core.nosqlStore.count('cdc_event_log')
          }
        });
      }

      if (url.pathname === '/graphql') {
        if (req.method === 'GET') {
          return sendJson(res, 200, { sdl: graphql.sdl });
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const result = await graphql.execute(body);
          return sendJson(res, 200, result);
        }
      }

      sendJson(res, 404, { error: 'Route not found', path: url.pathname });
    } catch (err) {
      core.observability.incCounter('http_errors_total');
      core.observability.error('bff.request_failed', { path: url.pathname, error: err?.message || String(err) });
      sendJson(res, 400, { error: err?.message || 'Bad request' });
    } finally {
      core.observability.recordLatency(url.pathname, performance.now() - reqStart);
    }
  });

  return { server, core, bff, sseClients };
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

// Start standalone when invoked directly
const isDirectRun = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isDirectRun) {
  const port = Number(process.env.BFF_PORT || 4000);
  const { server, core } = createBffServer();
  core.start();
  server.listen(port, () => {
    core.observability.info('bff.listening', { port, url: `http://localhost:${port}` });
  });
}
