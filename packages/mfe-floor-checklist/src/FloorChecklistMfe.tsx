import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import type { DailySaving, FloorLoad } from '../../shared-types/src/index';

export interface FloorChecklistMfeProps {
  floors: FloorLoad[];
  savings: DailySaving[];
  totalKwhSavedToday: number;
  totalCostSavedToday: number;
  simulatedHour: number;
  onSetFloorAcStatus: (floorId: string, status: 'ON' | 'ECO' | 'OFF') => void;
  onUpdateSchedule: (floorId: string, offTime: string, enabled: boolean) => void;
  busyFloorId?: string | null;
}

const OFF_TIME_OPTIONS = ['20:00', '21:00', '22:00'];

export const FloorChecklistMfe: React.FC<FloorChecklistMfeProps> = ({
  floors,
  savings,
  totalKwhSavedToday,
  totalCostSavedToday,
  simulatedHour,
  onSetFloorAcStatus,
  onUpdateSchedule,
  busyFloorId = null
}) => {
  const isAfterEightPm = simulatedHour >= 20;
  const flaggedFloors = floors.filter((f) => f.heavyAfterHours);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.mfeBadge}>MFE-3 · Floor Checklist</Text>
          <Text style={styles.title}>After-Hours Floor Power Checklist & AC Scheduler</Text>
        </View>

        <View style={styles.savingsPill}>
          <Text style={styles.savingsText}>
            Saved Today: {totalKwhSavedToday.toFixed(1)} kWh (${totalCostSavedToday.toFixed(2)})
          </Text>
        </View>
      </View>

      {/* After-Hours Status Banner */}
      <View style={[styles.banner, flaggedFloors.length > 0 ? styles.bannerWarn : styles.bannerOk]}>
        <Text style={styles.bannerTitle}>
          {isAfterEightPm
            ? flaggedFloors.length > 0
              ? `After-Hours Audit (${simulatedHour}:00): ${flaggedFloors.length} Floor(s) Flagged > ${flaggedFloors[0].heavyDrawThresholdKw} kW`
              : `After-Hours Audit (${simulatedHour}:00): All Non-Essential Floors Secured`
            : `Pre-8:00 PM Audit Preview (Simulated Hour: ${simulatedHour}:00) — Switch to 20:30 to Flag Empty Floors`}
        </Text>
        <Text style={styles.bannerSub}>
          AC shutdowns and schedule changes persist to PostgreSQL/SQLite + Debezium CDC Outbox and log verified kWh savings.
        </Text>
      </View>

      {/* Floor Checklist Grid */}
      <View style={styles.floorList}>
        {floors.map((floor) => {
          const isBusy = busyFloorId === floor.floorId;
          return (
            <View
              key={floor.floorId}
              style={[styles.floorRow, floor.heavyAfterHours && styles.floorRowFlagged]}
            >
              <View style={styles.floorTop}>
                <View style={styles.floorTitleWrap}>
                  <Text style={styles.floorName}>{floor.floorName}</Text>
                  <View style={styles.badgeRow}>
                    {floor.essentialOnly && (
                      <View style={styles.essentialBadge}>
                        <Text style={styles.essentialText}>ESSENTIAL SERVER WING</Text>
                      </View>
                    )}
                    {floor.heavyAfterHours && (
                      <View style={styles.heavyBadge}>
                        <Text style={styles.heavyText}>HEAVY DRAW AFTER 8 PM</Text>
                      </View>
                    )}
                  </View>
                </View>

                <Text style={[styles.floorKw, floor.heavyAfterHours && { color: '#f87171' }]}>
                  {floor.kw.toFixed(1)} kW
                </Text>
              </View>

              <Text style={styles.breakdownText}>
                HVAC: {floor.hvacKw} kW · Lighting: {floor.lightingKw} kW · Equipment: {floor.equipmentKw} kW
              </Text>

              <View style={styles.controlsRow}>
                {/* AC Mode Buttons */}
                <View style={styles.modeGroup}>
                  {(['ON', 'ECO', 'OFF'] as const).map((mode) => {
                    const active = floor.acStatus === mode;
                    return (
                      <Pressable
                        key={mode}
                        disabled={isBusy}
                        onPress={() => onSetFloorAcStatus(floor.floorId, mode)}
                        style={({ pressed }) => [
                          styles.modeBtn,
                          active &&
                            (mode === 'OFF'
                              ? styles.modeOffActive
                              : mode === 'ECO'
                                ? styles.modeEcoActive
                                : styles.modeOnActive),
                          pressed && { opacity: 0.75 }
                        ]}
                      >
                        <Text style={[styles.modeBtnText, active && styles.modeBtnTextActive]}>
                          AC {mode}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Shutdown Schedule Controls */}
                <View style={styles.schedGroup}>
                  <Text style={styles.schedLabel}>Auto-Off:</Text>
                  {OFF_TIME_OPTIONS.map((t) => {
                    const selected = floor.scheduledOffTime === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => onUpdateSchedule(floor.floorId, t, true)}
                        style={[styles.timeChip, selected && styles.timeChipActive]}
                      >
                        <Text style={[styles.timeChipText, selected && styles.timeChipTextActive]}>
                          {t}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() =>
                      onUpdateSchedule(floor.floorId, floor.scheduledOffTime, !floor.scheduleEnabled)
                    }
                    style={[
                      styles.toggleBtn,
                      floor.scheduleEnabled ? styles.toggleOn : styles.toggleOff
                    ]}
                  >
                    <Text style={styles.toggleText}>
                      {floor.scheduleEnabled ? 'SCHED ON' : 'PAUSED'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Daily Savings Ledger */}
      <View style={styles.ledgerCard}>
        <Text style={styles.ledgerTitle}>Daily kWh Savings Ledger ({savings.length} events today)</Text>
        {savings.slice(0, 5).map((item) => (
          <View key={item.id} style={styles.ledgerRow}>
            <Text style={styles.ledgerSource}>
              {item.floorName || item.floorId} · {item.actionSource}
            </Text>
            <Text style={styles.ledgerVal}>
              +{item.kwhSaved.toFixed(1)} kWh (${item.costSavedUsd.toFixed(2)} · {item.co2AvoidedKg} kg CO₂)
            </Text>
          </View>
        ))}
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
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8
  },
  mfeBadge: {
    color: '#34d399',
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
  savingsPill: {
    backgroundColor: '#064e3b',
    borderWidth: 1,
    borderColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999
  },
  savingsText: {
    color: '#a7f3d0',
    fontSize: 12,
    fontWeight: '700'
  },
  banner: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    gap: 4
  },
  bannerWarn: {
    backgroundColor: '#29150b',
    borderColor: '#f59e0b'
  },
  bannerOk: {
    backgroundColor: '#0b221c',
    borderColor: '#10b981'
  },
  bannerTitle: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700'
  },
  bannerSub: {
    color: '#cbd5e1',
    fontSize: 11
  },
  floorList: {
    gap: 10
  },
  floorRow: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 8
  },
  floorRowFlagged: {
    borderColor: '#ef4444',
    backgroundColor: '#1f1016'
  },
  floorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8
  },
  floorTitleWrap: {
    flex: 1,
    gap: 4
  },
  floorName: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '700'
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  essentialBadge: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6
  },
  essentialText: {
    color: '#93c5fd',
    fontSize: 9,
    fontWeight: '800'
  },
  heavyBadge: {
    backgroundColor: '#7f1d1d',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6
  },
  heavyText: {
    color: '#fecaca',
    fontSize: 9,
    fontWeight: '800'
  },
  floorKw: {
    color: '#e2e8f0',
    fontSize: 16,
    fontWeight: '800'
  },
  breakdownText: {
    color: '#94a3b8',
    fontSize: 11
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8
  },
  modeGroup: {
    flexDirection: 'row',
    gap: 6
  },
  modeBtn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  modeOnActive: {
    backgroundColor: '#1d4ed8',
    borderColor: '#60a5fa'
  },
  modeEcoActive: {
    backgroundColor: '#047857',
    borderColor: '#34d399'
  },
  modeOffActive: {
    backgroundColor: '#475569',
    borderColor: '#94a3b8'
  },
  modeBtnText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700'
  },
  modeBtnTextActive: {
    color: '#ffffff'
  },
  schedGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5
  },
  schedLabel: {
    color: '#94a3b8',
    fontSize: 11
  },
  timeChip: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155'
  },
  timeChipActive: {
    borderColor: '#38bdf8',
    backgroundColor: '#0c4a6e'
  },
  timeChipText: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '600'
  },
  timeChipTextActive: {
    color: '#e0f2fe'
  },
  toggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6
  },
  toggleOn: {
    backgroundColor: '#065f46'
  },
  toggleOff: {
    backgroundColor: '#334155'
  },
  toggleText: {
    color: '#f8fafc',
    fontSize: 10,
    fontWeight: '700'
  },
  ledgerCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 6
  },
  ledgerTitle: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2
  },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 6
  },
  ledgerSource: {
    color: '#94a3b8',
    fontSize: 11
  },
  ledgerVal: {
    color: '#34d399',
    fontSize: 11,
    fontWeight: '700'
  }
});
