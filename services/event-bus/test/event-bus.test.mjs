import test from 'node:test';
import assert from 'node:assert/strict';
import { EventStreamBroker } from '../src/index.mjs';

test('EventStreamBroker partitions deterministically and delivers to subscribers', async () => {
  const broker = new EventStreamBroker({ partitionsPerTopic: 3 });
  const received = [];
  broker.subscribe('energy.telemetry.live', (env) => received.push(env));

  const env1 = await broker.publish('energy.telemetry.live', { kw: 310 }, { key: 'bldg-1' });
  const env2 = await broker.publish('energy.telemetry.live', { kw: 325 }, { key: 'bldg-1' });

  await new Promise((r) => setTimeout(r, 20));

  assert.equal(env1.partition, env2.partition);
  assert.equal(env1.offset, 0);
  assert.equal(env2.offset, 1);
  assert.equal(received.length, 2);
  assert.equal(received[1].payload.kw, 325);
});
