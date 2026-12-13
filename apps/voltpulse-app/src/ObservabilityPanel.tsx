import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import type { ObservabilityResponse } from './bffClient';

interface ObservabilityPanelProps {
  data: ObservabilityResponse | null;
  onRefresh: () => void;
  onToggleFault: (degraded: boolean) => void;
}

export const ObservabilityPanel: React.FC<ObservabilityPanelProps> = ({
  data,
  onRefresh,
  onToggleFault
}) => {
  if (!data) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Loading Observability, Cache & CDC Telemetry...</Text>
      </View>
    );
  }

  const nosqlDegraded = data.observability.componentHealth?.nosqlStore?.status === 'DEGRADED';

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.badge}>SYSTEM ARCHITECTURE & OBSERVABILITY INSPECTOR</Text>
            <Text style={styles.title}>BFF Cache, Polyglot DB, Event Streaming (CDC) & Alerting</Text>
          </View>
          <View style={styles.btnRow}>
            <Pressable onPress={onRefresh} style={styles.btn}>
              <Text style={styles.btnText}>↻ Refresh Telemetry</Text>
            </Pressable>
            <Pressable
              onPress={() => onToggleFault(!nosqlDegraded)}
              style={[styles.btn, nosqlDegraded ? styles.btnRecover : styles.btnFault]}
            >
              <Text style={styles.btnText}>
                {nosqlDegraded ? '✓ Recover NoSQL Node' : '⚠ Simulate Component Fault'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Architecture Layer Health Grid */}
        <View style={styles.grid}>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>CACHING LAYER ({data.cache.backend})</Text>
            <Text style={styles.tileValue}>{data.cache.hitRatePct}% Hit Ratio</Text>
            <Text style={styles.tileSub}>
              Hits: {data.cache.hits} · Misses: {data.cache.misses} · CDC Invalidations: {data.cache.invalidations}
            </Text>
            <Text style={styles.tileSub}>
              Avg Hit: {data.cache.avgHitLatencyMs}ms vs Miss: {data.cache.avgMissLatencyMs}ms
            </Text>
          </View>

          <View style={styles.tile}>
            <Text style={styles.tileLabel}>POLYGLOT PERSISTENCE</Text>
            <Text style={styles.tileValue}>SQL + NoSQL Active</Text>
            <Text style={styles.tileSub}>SQL: {data.polyglot.sqlEngine}</Text>
            <Text style={styles.tileSub}>
              NoSQL: {data.polyglot.nosqlEngine} ({data.polyglot.telemetryDocsCount} telemetry, {data.polyglot.cdcDocsCount} CDC docs)
            </Text>
          </View>

          <View style={styles.tile}>
            <Text style={styles.tileLabel}>EVENT STREAMING & CDC</Text>
            <Text style={styles.tileValue}>{data.eventBus.publishedCount} Events Published</Text>
            <Text style={styles.tileSub}>Mode: {data.eventBus.mode}</Text>
            <Text style={styles.tileSub}>
              CDC Replicated: {data.eventBus.cdcEventsProcessed} · DLQ: {data.eventBus.dlqSize}
            </Text>
          </View>

          <View style={styles.tile}>
            <Text style={styles.tileLabel}>BFF API OBSERVABILITY</Text>
            <Text style={styles.tileValue}>p95: {data.observability.latency.p95Ms} ms</Text>
            <Text style={styles.tileSub}>
              Avg: {data.observability.latency.avgMs} ms · Uptime: {data.observability.uptimeSeconds}s
            </Text>
            <Text style={styles.tileSub}>
              HTTP Requests: {data.observability.counters.http_requests_total ?? 0}
            </Text>
          </View>
        </View>

        {/* Component Health Badges */}
        <View style={styles.healthRow}>
          {Object.entries(data.observability.componentHealth).map(([name, info]) => (
            <View
              key={name}
              style={[styles.healthPill, info.status === 'UP' ? styles.healthUp : styles.healthDown]}
            >
              <Text style={styles.healthText}>
                {name}: {info.status}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* System Alerts & CDC Outbox Stream */}
      <View style={styles.twoCol}>
        <View style={[styles.card, { flex: 1, minWidth: 280 }]}>
          <Text style={styles.sectionTitle}>CDC Outbox & Kafka Topic Stream</Text>
          {data.recentCdcEvents.length === 0 ? (
            <Text style={styles.muted}>
              Toggle any Floor AC status or schedule to watch real-time Debezium CDC Outbox events stream here.
            </Text>
          ) : (
            data.recentCdcEvents.slice(0, 6).map((ev) => (
              <View key={ev.id} style={styles.logLine}>
                <Text style={styles.cdcTopic}>{ev.topic}</Text>
                <Text style={styles.logText}>
                  {ev.eventType} ({ev.aggregateId}) · {new Date(ev.publishedAt).toLocaleTimeString()}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={[styles.card, { flex: 1, minWidth: 280 }]}>
          <Text style={styles.sectionTitle}>Automated Observability Alerts & Structured Logs</Text>
          {data.observability.systemAlerts.slice(0, 3).map((a) => (
            <View key={a.id} style={styles.sysAlert}>
              <Text style={styles.sysAlertTitle}>
                [{a.severity}] {a.code}
              </Text>
              <Text style={styles.logText}>{a.message}</Text>
            </View>
          ))}
          {data.observability.recentLogs.slice(0, 5).map((log, i) => (
            <View key={`${log.timestamp}-${i}`} style={styles.logLine}>
              <Text style={styles.logLevel}>
                [{log.level}] {log.event}
              </Text>
              <Text style={styles.muted}>{new Date(log.timestamp).toLocaleTimeString()}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  card: {
    backgroundColor: '#111827',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1f2937',
    gap: 12
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10
  },
  badge: { color: '#a78bfa', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  title: { color: '#f8fafc', fontSize: 17, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  btn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#475569',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9
  },
  btnFault: { backgroundColor: '#7c2d12', borderColor: '#f97316' },
  btnRecover: { backgroundColor: '#065f46', borderColor: '#10b981' },
  btnText: { color: '#f8fafc', fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    minWidth: 210,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 4
  },
  tileLabel: { color: '#94a3b8', fontSize: 10, fontWeight: '800' },
  tileValue: { color: '#f8fafc', fontSize: 16, fontWeight: '800' },
  tileSub: { color: '#cbd5e1', fontSize: 11 },
  healthRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  healthPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  healthUp: { backgroundColor: '#064e3b', borderColor: '#10b981' },
  healthDown: { backgroundColor: '#7f1d1d', borderColor: '#ef4444' },
  healthText: { color: '#f8fafc', fontSize: 11, fontWeight: '700' },
  twoCol: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  sectionTitle: { color: '#e2e8f0', fontSize: 14, fontWeight: '700' },
  muted: { color: '#94a3b8', fontSize: 11 },
  logLine: {
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 6,
    gap: 2
  },
  cdcTopic: { color: '#38bdf8', fontSize: 11, fontWeight: '700' },
  logLevel: { color: '#34d399', fontSize: 11, fontWeight: '700' },
  logText: { color: '#cbd5e1', fontSize: 11 },
  sysAlert: {
    backgroundColor: '#2b0f14',
    borderColor: '#dc2626',
    borderWidth: 1,
    borderRadius: 8,
    padding: 8
  },
  sysAlertTitle: { color: '#fca5a5', fontSize: 11, fontWeight: '800' }
});
