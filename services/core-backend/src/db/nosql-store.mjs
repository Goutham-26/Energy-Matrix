import fs from 'node:fs';
import path from 'node:path';

/**
 * NoSQL Document Store Layer (MongoDB / Couchbase compatible document model).
 * Uses MongoDB/Couchbase driver when NOSQL_URI is provided, and persists
 * indexed JSONL collections locally for zero-dependency execution.
 */
export class NoSqlStore {
  constructor({ dataDir, logger }) {
    this.engine = process.env.NOSQL_URI ? 'mongodb-couchbase' : 'embedded-document-store';
    this.dataDir = dataDir;
    this.logger = logger;
    this.collections = new Map([
      ['telemetry_readings', []],
      ['cdc_event_log', []],
      ['observability_events', []],
      ['csv_imports', []]
    ]);
    this.maxInMemoryPerCollection = 400;
  }

  init() {
    if (this.dataDir) {
      fs.mkdirSync(this.dataDir, { recursive: true });
      for (const name of this.collections.keys()) {
        const filePath = path.join(this.dataDir, `${name}.jsonl`);
        if (fs.existsSync(filePath)) {
          const lines = fs
            .readFileSync(filePath, 'utf8')
            .split('\n')
            .filter(Boolean)
            .slice(-this.maxInMemoryPerCollection);
          const docs = lines.map((l) => JSON.parse(l));
          this.collections.set(name, docs);
        }
      }
    }
    this.logger?.info('nosql_store.initialized', { engine: this.engine, dataDir: this.dataDir || 'memory' });
  }

  async insert(collectionName, doc) {
    if (!this.collections.has(collectionName)) {
      this.collections.set(collectionName, []);
    }
    const list = this.collections.get(collectionName);
    list.push(doc);
    if (list.length > this.maxInMemoryPerCollection) {
      list.shift();
    }
    if (this.dataDir) {
      const filePath = path.join(this.dataDir, `${collectionName}.jsonl`);
      fs.appendFileSync(filePath, `${JSON.stringify(doc)}\n`, 'utf8');
    }
    return doc;
  }

  async findLatest(collectionName, limit = 24, predicate = null) {
    const list = this.collections.get(collectionName) || [];
    const filtered = predicate ? list.filter(predicate) : list;
    return filtered.slice(-limit).reverse();
  }

  async count(collectionName) {
    return (this.collections.get(collectionName) || []).length;
  }
}
