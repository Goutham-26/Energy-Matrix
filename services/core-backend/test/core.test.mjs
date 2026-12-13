import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createCoreRuntime } from '../src/index.mjs';

test('Polyglot persistence + CDC outbox replicates floor AC shutdown to event bus and NoSQL', async () => {
  process.env.VOLTPULSE_QUIET = '1';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-core-'));
  const core = createCoreRuntime({
    dbPath: ':memory:',
    nosqlDir: tmpDir
  });

  const cdcEvents = [];
  core.eventBus.subscribe('cdc.sql.floors', (env) => cdcEvents.push(env));

  const updated = core.sqlStore.setFloorAcStatus('fl-2', 'OFF', 'Unit Test Shutdown');
  assert.equal(updated.ac_status, 'OFF');

  const count = await core.cdcProcessor.pollOnce();
  assert.equal(count, 1);

  await new Promise((r) => setTimeout(r, 20));
  assert.equal(cdcEvents.length, 1);
  assert.equal(cdcEvents[0].payload.after.acStatus, 'OFF');

  const nosqlCdc = await core.nosqlStore.findLatest('cdc_event_log', 5);
  assert.equal(nosqlCdc.length, 1);
  assert.equal(nosqlCdc[0].aggregateId, 'fl-2');

  const savings = core.sqlStore.getDailySavings('bldg-travancore');
  assert.ok(savings.some((s) => s.floor_id === 'fl-2' && s.kwh_saved > 0));
});
