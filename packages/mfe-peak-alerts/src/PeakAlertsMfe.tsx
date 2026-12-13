import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import type { PeakAlert, TelemetrySnapshot } from '../../shared-types/src/index';

export interface PeakAlertsMfeProps {
  telemetry: TelemetrySnapshot;
  alerts: PeakAlert[];
  onTrimLoads: () => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onTriggerSpikeDemo: () => void;
  busy?: boolean;
}

export const PeakAlertsMfe: React.FC<PeakAlertsMfeProps> = ({
  telemetry,
  alerts,
  onTrimLoads,
  onAcknowledgeAlert,
  onTriggerSpikeDemo,
  busy = false
}) => {
  const pct = Math.min(120, telemetry.utilizationPct);
  const isCritical = telemetry.totalLoadKw >= telemetry.penaltyThresholdKw;
  const isWarning = telemetry.isPeakWarning;

  const barColor = isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.mfeBadge}>MFE-2 · Peak Alerts</Text>
          <Text style={styles.title}>Peak-Tariff Spike Alert & Load Trimming</Text>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={onTriggerSpikeDemo}
            disabled={busy}
            style={({ pressed }) => [styles.btnSecondary, pressed && styles.pressed]}
          >
            <Text style={styles.btnSecondaryText}>⚡ Simulate Spike</Text>
          </Pressable>
          <Pressable
            onPress={onTrimLoads}
            disabled={busy}
            style={({ pressed }) => [
              styles.btnPrimary,
              isWarning && styles.btnDanger,
              pressed && styles.pressed
            ]}
          >
            <Text style={styles.btnPrimaryText}>
              {busy ? 'Trimming...' : 'Trim Non-Essential Loads'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Penalty Threshold Gauge */}
      <View style={[styles.gaugeCard, isWarning && styles.gaugeCardAlert]}>
        <View style={styles.gaugeTop}>
          <Text style={styles.gaugeTitle}>
            {isCritical
              ? 'CRITICAL: Penalty Cap Exceeded!'
              : isWarning
                ? 'WARNING: Approaching Utility Penalty Threshold'
                : 'NOMINAL: Demand Safely Below Penalty Cap'}
          </Text>
          <Text style={[styles.gaugePct, { color: barColor }]}>
            {telemetry.totalLoadKw.toFixed(1)} / {telemetry.penaltyThresholdKw} kW ({telemetry.utilizationPct}%)
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.min(100, pct)}%`, backgroundColor: barColor }]} />
          <View style={[styles.warningMarker, { left: '88%' }]} />
        </View>

        <Text style={styles.gaugeHint}>
          Warning triggers at 88% ({Math.round(telemetry.penaltyThresholdKw * 0.88)} kW) via Event Bus CDC push alerts.
        </Text>
      </View>

      {/* Alert Feed */}
      <View style={styles.feedHeader}>
        <Text style={styles.feedTitle}>Active & Recent Spike Incidents ({alerts.length})</Text>
      </View>

      {alerts.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            No peak-tariff incidents logged. Click "Simulate Spike" to test real-time Kafka/SSE alerting.
          </Text>
        </View>
      ) : (
        <View style={styles.alertList}>
          {alerts.slice(0, 6).map((alert) => {
            const open = alert.status === 'OPEN';
            return (
              <View
                key={alert.id}
                style={[
                  styles.alertItem,
                  alert.severity === 'CRITICAL'
                    ? styles.alertCritical
                    : alert.severity === 'WARNING'
                      ? styles.alertWarn
                      : styles.alertInfo
                ]}
              >
                <View style={styles.alertMetaRow}>
                  <Text style={styles.alertSeverity}>
                    {alert.severity} · {alert.category}
                  </Text>
                  <Text style={styles.alertTime}>
                    {new Date(alert.createdAt).toLocaleTimeString()} · {alert.status}
                  </Text>
                </View>
                <Text style={styles.alertTitle}>{alert.title}</Text>
                <Text style={styles.alertMsg}>{alert.message}</Text>
                {open && (
                  <View style={styles.alertActions}>
                    <Pressable
                      onPress={() => onAcknowledgeAlert(alert.id)}
                      style={({ pressed }) => [styles.ackBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.ackBtnText}>Acknowledge Incident</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#111827',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1f2937',
    gap: 14
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10
  },
  mfeBadge: {
    color: '#f472b6',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 2
  },
  title: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '700'
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  btnPrimary: {
    backgroundColor: '#0ea5e9',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10
  },
  btnDanger: {
    backgroundColor: '#dc2626'
  },
  btnPrimaryText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12
  },
  btnSecondary: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#475569',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10
  },
  btnSecondaryText: {
    color: '#fbbf24',
    fontWeight: '700',
    fontSize: 12
  },
  pressed: {
    opacity: 0.75
  },
  gaugeCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 8
  },
  gaugeCardAlert: {
    borderColor: '#ef4444',
    backgroundColor: '#230d12'
  },
  gaugeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6
  },
  gaugeTitle: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700'
  },
  gaugePct: {
    fontSize: 13,
    fontWeight: '800'
  },
  progressTrack: {
    height: 12,
    backgroundColor: '#1e293b',
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative'
  },
  progressFill: {
    height: '100%',
    borderRadius: 999
  },
  warningMarker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#f8fafc'
  },
  gaugeHint: {
    color: '#94a3b8',
    fontSize: 11
  },
  feedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  feedTitle: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '700'
  },
  emptyBox: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  emptyText: {
    color: '#94a3b8',
    fontSize: 12
  },
  alertList: {
    gap: 8
  },
  alertItem: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    gap: 4
  },
  alertCritical: {
    backgroundColor: '#2b0f14',
    borderColor: '#dc2626'
  },
  alertWarn: {
    backgroundColor: '#241a08',
    borderColor: '#d97706'
  },
  alertInfo: {
    backgroundColor: '#0f172a',
    borderColor: '#334155'
  },
  alertMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap'
  },
  alertSeverity: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '800'
  },
  alertTime: {
    color: '#94a3b8',
    fontSize: 10
  },
  alertTitle: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700'
  },
  alertMsg: {
    color: '#cbd5e1',
    fontSize: 12,
    lineHeight: 17
  },
  alertActions: {
    flexDirection: 'row',
    marginTop: 4
  },
  ackBtn: {
    backgroundColor: '#1e293b',
    borderColor: '#475569',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8
  },
  ackBtnText: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '600'
  }
});
