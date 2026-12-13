import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Line, Rect, Circle, Text as SvgText } from 'react-native-svg';
import type { TelemetrySnapshot } from '../../shared-types/src/index';

export interface SolarMeterMfeProps {
  telemetry: TelemetrySnapshot;
  history: TelemetrySnapshot[];
  compact?: boolean;
}

export const SolarMeterMfe: React.FC<SolarMeterMfeProps> = ({ telemetry, history, compact = false }) => {
  const series = history.length > 0 ? history.slice(-16) : [telemetry];
  const maxY = Math.max(telemetry.penaltyThresholdKw * 1.15, ...series.map((s) => s.totalLoadKw), 250);

  const chartW = compact ? 320 : 560;
  const chartH = 185;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 24;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const toX = (idx: number) =>
    series.length <= 1 ? padL + innerW / 2 : padL + (idx / (series.length - 1)) * innerW;
  const toY = (val: number) => padT + innerH - Math.min(1, Math.max(0, val / maxY)) * innerH;

  const buildPath = (extractor: (s: TelemetrySnapshot) => number) =>
    series
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(extractor(s)).toFixed(1)}`)
      .join(' ');

  const solarPath = buildPath((s) => s.solarKw);
  const gridPath = buildPath((s) => s.gridKw);
  const totalPath = buildPath((s) => s.totalLoadKw);
  const thresholdY = toY(telemetry.penaltyThresholdKw);

  const cleanSupplyKw = Math.max(0, telemetry.solarKw + Math.max(0, telemetry.batteryKw));
  const cleanPct =
    telemetry.totalLoadKw > 0
      ? Math.min(100, Math.round((cleanSupplyKw / telemetry.totalLoadKw) * 100))
      : 0;
  const gridPct = Math.max(0, 100 - cleanPct);

  const batteryAction =
    telemetry.batteryKw < -0.5
      ? `Charging (${Math.abs(telemetry.batteryKw)} kW)`
      : telemetry.batteryKw > 0.5
        ? `Discharging (+${telemetry.batteryKw} kW)`
        : 'Standby (0 kW)';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.mfeBadge}>MFE-1 · Solar & Grid</Text>
          <Text style={styles.title}>Live Solar vs. Grid Usage Meter</Text>
        </View>
        <View style={[styles.tariffPill, telemetry.isPeakWarning ? styles.tariffWarn : styles.tariffNormal]}>
          <Text style={styles.tariffText}>
            {telemetry.tariffTier} · ${telemetry.tariffRatePerKwh.toFixed(2)}/kWh
          </Text>
        </View>
      </View>

      {/* 4 Live Source KPI Tiles */}
      <View style={styles.kpiGrid}>
        <View style={[styles.kpiBox, { borderColor: '#f59e0b' }]}>
          <Text style={styles.kpiLabel}>ROOFTOP SOLAR</Text>
          <Text style={[styles.kpiValue, { color: '#fbbf24' }]}>{telemetry.solarKw.toFixed(1)} kW</Text>
          <Text style={styles.kpiSub}>Active PV array</Text>
        </View>

        <View style={[styles.kpiBox, { borderColor: '#06b6d4' }]}>
          <Text style={styles.kpiLabel}>BATTERY STORAGE</Text>
          <Text style={[styles.kpiValue, { color: '#22d3ee' }]}>{telemetry.batterySocPct.toFixed(0)}% SoC</Text>
          <Text style={styles.kpiSub}>{batteryAction}</Text>
        </View>

        <View style={[styles.kpiBox, { borderColor: telemetry.isPeakWarning ? '#ef4444' : '#6366f1' }]}>
          <Text style={styles.kpiLabel}>UTILITY GRID DRAW</Text>
          <Text style={[styles.kpiValue, { color: telemetry.isPeakWarning ? '#f87171' : '#818cf8' }]}>
            {telemetry.gridKw.toFixed(1)} kW
          </Text>
          <Text style={styles.kpiSub}>{gridPct}% of building load</Text>
        </View>

        <View style={[styles.kpiBox, { borderColor: '#10b981' }]}>
          <Text style={styles.kpiLabel}>TOTAL DEMAND</Text>
          <Text style={[styles.kpiValue, { color: '#f8fafc' }]}>{telemetry.totalLoadKw.toFixed(1)} kW</Text>
          <Text style={styles.kpiSub}>Cap: {telemetry.penaltyThresholdKw} kW</Text>
        </View>
      </View>

      {/* Clean Energy vs Grid Mix Bar */}
      <View style={styles.mixSection}>
        <View style={styles.mixLabels}>
          <Text style={styles.mixText}>Clean Mix (Solar + Battery): {cleanPct}%</Text>
          <Text style={styles.mixText}>Utility Grid: {gridPct}%</Text>
        </View>
        <View style={styles.mixTrack}>
          <View style={[styles.mixFillClean, { width: `${cleanPct}%` }]} />
          <View style={[styles.mixFillGrid, { width: `${gridPct}%` }]} />
        </View>
      </View>

      {/* Cross-Platform SVG Chart */}
      <View style={styles.chartWrap}>
        <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
          <Rect x={padL} y={padT} width={innerW} height={innerH} fill="#0b1220" rx={6} />

          {/* Horizontal Gridlines */}
          {[0.25, 0.5, 0.75].map((ratio) => {
            const y = padT + innerH * (1 - ratio);
            const val = Math.round(maxY * ratio);
            return (
              <React.Fragment key={ratio}>
                <Line x1={padL} y1={y} x2={padL + innerW} y2={y} stroke="#1e293b" strokeWidth={1} />
                <SvgText x={4} y={y + 4} fill="#64748b" fontSize={10}>
                  {val}
                </SvgText>
              </React.Fragment>
            );
          })}

          {/* Penalty Threshold Line */}
          <Line
            x1={padL}
            y1={thresholdY}
            x2={padL + innerW}
            y2={thresholdY}
            stroke="#ef4444"
            strokeWidth={1.5}
            strokeDasharray="5,4"
          />
          <SvgText x={padL + 6} y={Math.max(14, thresholdY - 5)} fill="#fca5a5" fontSize={10}>
            Penalty Cap ({telemetry.penaltyThresholdKw} kW)
          </SvgText>

          {/* Series Lines */}
          <Path d={totalPath} fill="none" stroke="#e2e8f0" strokeWidth={2} />
          <Path d={gridPath} fill="none" stroke="#818cf8" strokeWidth={2.5} />
          <Path d={solarPath} fill="none" stroke="#fbbf24" strokeWidth={2.5} />

          {/* Latest Sample Dots */}
          {series.length > 0 && (
            <>
              <Circle
                cx={toX(series.length - 1)}
                cy={toY(series[series.length - 1].solarKw)}
                r={4}
                fill="#fbbf24"
              />
              <Circle
                cx={toX(series.length - 1)}
                cy={toY(series[series.length - 1].gridKw)}
                r={4}
                fill="#818cf8"
              />
              <Circle
                cx={toX(series.length - 1)}
                cy={toY(series[series.length - 1].totalLoadKw)}
                r={3.5}
                fill="#e2e8f0"
              />
            </>
          )}

          <SvgText x={padL} y={chartH - 5} fill="#64748b" fontSize={10}>
            Live telemetry stream ({series.length} samples)
          </SvgText>
        </Svg>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: '#fbbf24' }]} />
            <Text style={styles.legendText}>Solar kW</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: '#818cf8' }]} />
            <Text style={styles.legendText}>Grid kW</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: '#e2e8f0' }]} />
            <Text style={styles.legendText}>Total Demand kW</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: '#ef4444' }]} />
            <Text style={styles.legendText}>Penalty Cap</Text>
          </View>
        </View>
      </View>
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
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 8
  },
  mfeBadge: {
    color: '#38bdf8',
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
  tariffPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1
  },
  tariffNormal: {
    backgroundColor: '#0f172a',
    borderColor: '#334155'
  },
  tariffWarn: {
    backgroundColor: '#450a0a',
    borderColor: '#ef4444'
  },
  tariffText: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '600'
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  kpiBox: {
    flexGrow: 1,
    minWidth: 135,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    borderLeftWidth: 3,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  kpiLabel: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4
  },
  kpiSub: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2
  },
  mixSection: {
    gap: 6
  },
  mixLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  mixText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600'
  },
  mixTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#1e293b',
    flexDirection: 'row',
    overflow: 'hidden'
  },
  mixFillClean: {
    backgroundColor: '#f59e0b',
    height: '100%'
  },
  mixFillGrid: {
    backgroundColor: '#6366f1',
    height: '100%'
  },
  chartWrap: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 8,
    paddingHorizontal: 4
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  legendText: {
    color: '#94a3b8',
    fontSize: 11
  }
});
