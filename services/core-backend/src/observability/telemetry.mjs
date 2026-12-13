import { randomUUID } from 'node:crypto';

/**
 * Structured JSON logger + Prometheus-compatible metrics + automated component alerting.
 */
export class ObservabilityEngine {
  constructor(serviceName = 'voltpulse-core') {
    this.serviceName = serviceName;
    this.logs = [];
    this.maxLogs = 200;
    this.counters = new Map();
    this.latencySamples = [];
    this.alerts = [];
    this.componentHealth = {
      sqlStore: { status: 'UP', latencyMs: 1.2 },
      nosqlStore: { status: 'UP', latencyMs: 0.8 },
      cacheLayer: { status: 'UP', hitRatePct: 0 },
      eventBus: { status: 'UP', mode: 'embedded-kafka-compatible' }
    };
  }

  log(level, event, meta = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service: this.serviceName,
      event,
      ...meta
    };
    this.logs.unshift(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs.pop();
    }
    if (process.env.VOLTPULSE_QUIET !== '1') {
      const line = JSON.stringify(entry);
      if (level === 'ERROR' || level === 'WARN') {
        console.error(line);
      } else {
        console.log(line);
      }
    }
    return entry;
  }

  info(event, meta) {
    return this.log('INFO', event, meta);
  }

  warn(event, meta) {
    return this.log('WARN', event, meta);
  }

  error(event, meta) {
    return this.log('ERROR', event, meta);
  }

  incCounter(name, value = 1) {
    this.counters.set(name, (this.counters.get(name) ?? 0) + value);
  }

  recordLatency(route, ms) {
    this.latencySamples.push({ route, ms, at: Date.now() });
    if (this.latencySamples.length > 300) {
      this.latencySamples.shift();
    }
    if (ms > 250) {
      this.raiseSystemAlert('WARNING', 'HIGH_API_LATENCY', `Elevated latency on ${route}: ${ms.toFixed(1)}ms`, ms, 250);
    }
  }

  raiseSystemAlert(severity, code, message, metricValue = 0, thresholdValue = 0) {
    const alert = {
      id: `sys-${randomUUID().slice(0, 8)}`,
      severity,
      code,
      message,
      metricValue,
      thresholdValue,
      status: 'OPEN',
      createdAt: new Date().toISOString()
    };
    this.alerts.unshift(alert);
    if (this.alerts.length > 50) this.alerts.pop();
    this.warn('observability.alert_triggered', alert);
    return alert;
  }

  updateHealth(component, patch) {
    this.componentHealth[component] = {
      ...(this.componentHealth[component] || {}),
      ...patch,
      checkedAt: new Date().toISOString()
    };
    if (patch.status === 'DEGRADED' || patch.status === 'DOWN') {
      this.raiseSystemAlert(
        'CRITICAL',
        `COMPONENT_${component.toUpperCase()}_${patch.status}`,
        `Component ${component} transitioned to ${patch.status}`,
        1,
        0
      );
    }
  }

  getLatencyStats() {
    if (this.latencySamples.length === 0) {
      return { avgMs: 0, p95Ms: 0, sampleCount: 0 };
    }
    const sorted = this.latencySamples.map((s) => s.ms).sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return {
      avgMs: Number((sum / sorted.length).toFixed(2)),
      p95Ms: Number(sorted[p95Idx].toFixed(2)),
      sampleCount: sorted.length
    };
  }

  toPrometheusText(extraMetrics = {}) {
    const lines = [
      '# HELP voltpulse_requests_total Total BFF/Core requests processed',
      '# TYPE voltpulse_requests_total counter'
    ];
    for (const [k, v] of this.counters.entries()) {
      const safe = k.replace(/[^a-zA-Z0-9_]/g, '_');
      lines.push(`voltpulse_${safe} ${v}`);
    }
    const lat = this.getLatencyStats();
    lines.push(
      '# HELP voltpulse_api_latency_p95_ms 95th percentile API latency in milliseconds',
      '# TYPE voltpulse_api_latency_p95_ms gauge',
      `voltpulse_api_latency_p95_ms ${lat.p95Ms}`,
      '# HELP voltpulse_api_latency_avg_ms Average API latency in milliseconds',
      '# TYPE voltpulse_api_latency_avg_ms gauge',
      `voltpulse_api_latency_avg_ms ${lat.avgMs}`
    );
    for (const [k, v] of Object.entries(extraMetrics)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        lines.push(`voltpulse_${k} ${v}`);
      }
    }
    return `${lines.join('\n')}\n`;
  }

  getSnapshot() {
    return {
      service: this.serviceName,
      uptimeSeconds: Math.round(process.uptime()),
      latency: this.getLatencyStats(),
      counters: Object.fromEntries(this.counters.entries()),
      componentHealth: this.componentHealth,
      systemAlerts: this.alerts.slice(0, 15),
      recentLogs: this.logs.slice(0, 25)
    };
  }
}
