import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createCoreRuntime } from '../../core-backend/src/index.mjs';
import { createBffServer } from '../src/index.mjs';

test('BFF exposes REST, GraphQL, Cache HIT/MISS headers, and Prometheus /metrics', async () => {
  process.env.VOLTPULSE_QUIET = '1';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-bff-'));
  const core = createCoreRuntime({ dbPath: ':memory:', nosqlDir: tmpDir });
  const { server } = createBffServer({ core });

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1st dashboard call -> MISS
    const res1 = await fetch(`${base}/api/v1/dashboard`);
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('x-cache'), 'MISS');
    const body1 = await res1.json();
    assert.equal(body1.telemetry.buildingId, 'bldg-travancore');

    // 2nd dashboard call -> HIT
    const res2 = await fetch(`${base}/api/v1/dashboard`);
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('x-cache'), 'HIT');

    // GraphQL mutation: setSimulatedHour(21) -> After-hours audit
    const gqlRes = await fetch(`${base}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'mutation { setSimulatedHour(hour: $hour) { simulatedHour totalLoadKw } }',
        variables: { hour: 21 }
      })
    });
    assert.equal(gqlRes.status, 200);
    const gqlJson = await gqlRes.json();
    assert.equal(gqlJson.data.setSimulatedHour.simulatedHour, 21);

    // Metrics endpoint
    const metricsRes = await fetch(`${base}/metrics`);
    assert.equal(metricsRes.status, 200);
    const metricsText = await metricsRes.text();
    assert.match(metricsText, /voltpulse_cache_hits_total 1/);

    // CSV upload & elaboration endpoint
    const csvSample = [
      'timestamp,floor,solar_kw,battery_kw,grid_kw,total_load_kw,ac_status',
      '2026-11-12T13:00,Floor 2,200,0,120,320,ON',
      '2026-11-12T18:30,Floor 4,10,40,385,435,ON',
      '2026-11-12T21:00,Floor 2,0,0,180,180,ON'
    ].join('\n');

    const csvRes = await fetch(`${base}/api/v1/csv/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'test-meter.csv', csvText: csvSample })
    });
    assert.equal(csvRes.status, 200);
    const csvJson = await csvRes.json();
    assert.equal(csvJson.report.rowCount, 3);
    assert.equal(csvJson.report.summary.peakLoadKw, 435);
    assert.equal(csvJson.report.summary.penaltyBreachCount, 1);
    assert.equal(csvJson.report.summary.afterHoursWasteRows, 1);
    assert.equal(csvJson.report.penaltyThresholdKw, 420);
    assert.equal(csvJson.report.summary.avgSolarKw, 70);
    assert.equal(csvJson.report.series.length, 3);
    assert.equal(csvJson.report.findings.length, 2);
    assert.equal(csvJson.report.previewRows.length, 3);
    assert.ok(csvJson.report.narrativeParagraphs.length >= 3);
    assert.equal(typeof csvJson.report.recommendations[0].action, 'string');

    // Apply CSV recommendations -> updates SQL schedules + CDC
    const applyRes = await fetch(`${base}/api/v1/csv/apply-recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.equal(applyRes.status, 200);
    const applyJson = await applyRes.json();
    assert.ok(applyJson.updatedCount >= 1);
  } finally {
    core.stop();
    await new Promise((resolve) => server.close(resolve));
  }
});
