import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventStreamBroker, CdcOutboxProcessor } from '../../event-bus/src/index.mjs';
import { ObservabilityEngine } from './observability/telemetry.mjs';
import { SqlStore } from './db/sql-store.mjs';
import { NoSqlStore } from './db/nosql-store.mjs';
import { EnergyEngine } from './energy/engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

/**
 * Bootstraps the Core Backend runtime:
 * - Polyglot Persistence (SQL + NoSQL)
 * - Event Streaming & CDC Outbox Processor
 * - Observability & Alerting Engine
 * - Smart Meter & Solar/Grid Simulation Engine
 */
export function createCoreRuntime(options = {}) {
  const observability = new ObservabilityEngine(options.serviceName || 'voltpulse-core');
  const eventBus = new EventStreamBroker();

  const sqlStore = new SqlStore({
    dbPath: options.dbPath ?? path.join(repoRoot, 'data', 'voltpulse.db'),
    schemaPath: path.join(repoRoot, 'infra', 'sql', '001_init.sql'),
    logger: observability
  });
  sqlStore.init();

  const nosqlStore = new NoSqlStore({
    dataDir: options.nosqlDir ?? path.join(repoRoot, 'data', 'nosql'),
    logger: observability
  });
  nosqlStore.init();

  const cdcProcessor = new CdcOutboxProcessor({
    sqlStore,
    nosqlStore,
    eventBus,
    logger: observability,
    pollIntervalMs: options.cdcPollMs ?? 350
  });

  const energyEngine = new EnergyEngine({
    sqlStore,
    nosqlStore,
    eventBus,
    observability
  });

  observability.updateHealth('sqlStore', { status: 'UP', engine: sqlStore.engine });
  observability.updateHealth('nosqlStore', { status: 'UP', engine: nosqlStore.engine });
  observability.updateHealth('eventBus', { status: 'UP', mode: eventBus.mode });

  return {
    observability,
    eventBus,
    sqlStore,
    nosqlStore,
    cdcProcessor,
    energyEngine,
    start() {
      cdcProcessor.start();
      energyEngine.start(options.tickIntervalMs ?? 2500);
      observability.info('core_runtime.started', {
        sqlEngine: sqlStore.engine,
        nosqlEngine: nosqlStore.engine,
        eventBusMode: eventBus.mode
      });
    },
    stop() {
      energyEngine.stop();
      cdcProcessor.stop();
      observability.info('core_runtime.stopped');
    }
  };
}

export { ObservabilityEngine, SqlStore, NoSqlStore, EnergyEngine };
export { analyzeEnergyCsv } from './energy/csv-analyzer.mjs';
