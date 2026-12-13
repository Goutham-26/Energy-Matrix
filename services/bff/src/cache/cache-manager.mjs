/**
 * Redis-compatible Caching Layer with TTL, LRU eviction, hit/miss telemetry,
 * and Event-Bus CDC invalidation hooks.
 */
export class CacheManager {
  constructor({ eventBus, observability, defaultTtlMs = 4000, maxEntries = 200 } = {}) {
    this.backend = process.env.REDIS_URL ? 'redis' : 'embedded-redis-compatible';
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.eventBus = eventBus;
    this.observability = observability;
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      invalidations: 0,
      totalHitMs: 0,
      totalMissMs: 0
    };

    if (this.eventBus) {
      this.eventBus.subscribe('system.cache.invalidate', (envelope) => {
        const keys = envelope?.payload?.keys || [];
        for (const k of keys) {
          this.invalidate(k);
        }
        this.observability?.info('cache.cdc_invalidated', {
          reason: envelope?.payload?.reason,
          keys
        });
      });
    }
  }

  async getOrLoad(key, loader, ttlMs = this.defaultTtlMs) {
    const start = performance.now();
    const existing = this.store.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      // Refresh LRU order
      this.store.delete(key);
      this.store.set(key, existing);
      const elapsed = Number((performance.now() - start).toFixed(3));
      this.stats.hits += 1;
      this.stats.totalHitMs += elapsed;
      this._syncHealth();
      return { value: existing.value, hit: true, latencyMs: elapsed };
    }

    if (existing) {
      this.store.delete(key);
    }

    const value = await loader();
    this.set(key, value, ttlMs);
    const elapsed = Number((performance.now() - start).toFixed(3));
    this.stats.misses += 1;
    this.stats.totalMissMs += elapsed;
    this._syncHealth();
    return { value, hit: false, latencyMs: elapsed };
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs
    });
    this.stats.sets += 1;
  }

  invalidate(key) {
    if (this.store.delete(key)) {
      this.stats.invalidations += 1;
      return true;
    }
    return false;
  }

  invalidatePrefix(prefix) {
    let count = 0;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
        count += 1;
      }
    }
    this.stats.invalidations += count;
    return count;
  }

  _syncHealth() {
    const total = this.stats.hits + this.stats.misses;
    const hitRatePct = total > 0 ? Number(((this.stats.hits / total) * 100).toFixed(1)) : 0;
    this.observability?.updateHealth('cacheLayer', {
      status: 'UP',
      backend: this.backend,
      hitRatePct
    });
  }

  getMetrics() {
    const total = this.stats.hits + this.stats.misses;
    return {
      backend: this.backend,
      entries: this.store.size,
      hits: this.stats.hits,
      misses: this.stats.misses,
      invalidations: this.stats.invalidations,
      hitRatePct: total > 0 ? Number(((this.stats.hits / total) * 100).toFixed(1)) : 0,
      avgHitLatencyMs: this.stats.hits > 0 ? Number((this.stats.totalHitMs / this.stats.hits).toFixed(3)) : 0,
      avgMissLatencyMs: this.stats.misses > 0 ? Number((this.stats.totalMissMs / this.stats.misses).toFixed(3)) : 0
    };
  }
}
