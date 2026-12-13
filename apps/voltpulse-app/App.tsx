import React, { useCallback, useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { DashboardBundle } from '@voltpulse/shared-types';
import { SolarMeterMfe } from '@voltpulse/mfe-solar-meter';
import { PeakAlertsMfe } from '@voltpulse/mfe-peak-alerts';
import { FloorChecklistMfe } from '@voltpulse/mfe-floor-checklist';
import { CsvInsightsPanel } from './src/CsvInsightsPanel';
import {
  BFF_BASE_URL,
  acknowledgeAlert,
  fetchDashboard,
  fetchObservability,
  setFloorAcStatus,
  setSimulatedHourViaGraphQL,
  toggleObservabilityFault,
  triggerPeakSpikeDemo,
  trimNonEssentialLoads,
  updateAcSchedule,
  type ObservabilityResponse
} from './src/bffClient';
import { ObservabilityPanel } from './src/ObservabilityPanel';

type ActiveTab = 'overview' | 'solar' | 'alerts' | 'floors' | 'csv' | 'observability';

const TIME_PRESETS = [
  { label: '14:00 Solar Peak', hour: 14 },
  { label: '18:30 Peak Tariff', hour: 18 },
  { label: '20:30 After-Hours', hour: 20 }
];

export default function App() {
  const { width } = useWindowDimensions();
  const isWide = width >= 980;

  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [obsData, setObsData] = useState<ObservabilityResponse | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [streamStatus, setStreamStatus] = useState<'LIVE SSE' | 'POLLING'>('POLLING');
  const [busyAction, setBusyAction] = useState(false);
  const [busyFloorId, setBusyFloorId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const dash = await fetchDashboard();
      setBundle(dash);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach BFF');
    }
  }, []);

  const loadObservability = useCallback(async () => {
    try {
      const data = await fetchObservability();
      setObsData(data);
    } catch {
      // ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    loadAll();
    loadObservability();

    // Real-time SSE Push Stream on Web (EventSource), plus periodic sync for Mobile/fallback
    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        es = new EventSource(`${BFF_BASE_URL}/api/v1/stream`);
        es.addEventListener('connected', () => setStreamStatus('LIVE SSE'));
        es.addEventListener('telemetry', () => {
          loadAll();
        });
        es.addEventListener('peak_alert', () => {
          loadAll();
        });
        es.addEventListener('cdc_event', () => {
          loadAll();
          loadObservability();
        });
        es.onerror = () => setStreamStatus('POLLING');
      } catch {
        setStreamStatus('POLLING');
      }
    }

    const timer = setInterval(() => {
      loadAll();
      if (activeTab === 'observability') {
        loadObservability();
      }
    }, 3000);

    return () => {
      clearInterval(timer);
      es?.close();
    };
  }, [activeTab, loadAll, loadObservability]);

  const handleTrimLoads = async () => {
    setBusyAction(true);
    try {
      await trimNonEssentialLoads();
      await loadAll();
    } finally {
      setBusyAction(false);
    }
  };

  const handleTriggerSpike = async () => {
    setBusyAction(true);
    try {
      await triggerPeakSpikeDemo();
      await loadAll();
    } finally {
      setBusyAction(false);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    await acknowledgeAlert(alertId);
    await loadAll();
  };

  const handleSetAcStatus = async (floorId: string, status: 'ON' | 'ECO' | 'OFF') => {
    setBusyFloorId(floorId);
    try {
      await setFloorAcStatus(floorId, status);
      await loadAll();
    } finally {
      setBusyFloorId(null);
    }
  };

  const handleUpdateSchedule = async (floorId: string, offTime: string, enabled: boolean) => {
    setBusyFloorId(floorId);
    try {
      await updateAcSchedule(floorId, offTime, enabled);
      await loadAll();
    } finally {
      setBusyFloorId(null);
    }
  };

  const handlePresetHour = async (hour: number) => {
    setBusyAction(true);
    try {
      await setSimulatedHourViaGraphQL(hour);
      await loadAll();
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleFault = async (degraded: boolean) => {
    await toggleObservabilityFault(degraded);
    await loadObservability();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* App Shell Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.brandBlock}>
            <View style={styles.brandRow}>
              <Text style={styles.logo}>⚡ Energy Matrix</Text>
              <View style={styles.livePill}>
                <View style={[styles.liveDot, streamStatus === 'LIVE SSE' && styles.liveDotOn]} />
                <Text style={styles.liveText}>{streamStatus}</Text>
              </View>
              {bundle?.cacheMeta && (
                <View style={styles.cachePill}>
                  <Text style={styles.cacheText}>
                    BFF CACHE: {bundle.cacheMeta.hit ? 'HIT' : 'MISS'} ({bundle.cacheMeta.latencyMs}ms)
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Interactive Hackathon Demo Time-of-Day Switcher (uses GraphQL Mutation) */}
          <View style={styles.presetRow}>
            {TIME_PRESETS.map((p) => {
              const active = bundle?.simulatedHour === p.hour;
              return (
                <Pressable
                  key={p.hour}
                  onPress={() => handlePresetHour(p.hour)}
                  style={[styles.presetBtn, active && styles.presetBtnActive]}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Micro-Frontend Navigation Tabs */}
        <View style={styles.tabBar}>
          {(
            [
              { id: 'overview', label: 'All MFEs Overview' },
              { id: 'solar', label: 'MFE 1: Solar vs. Grid' },
              { id: 'alerts', label: 'MFE 2: Peak Alerts' },
              { id: 'floors', label: 'MFE 3: After-Hours Checklist' },
              { id: 'csv', label: 'MFE 4: CSV Analysis' },
              { id: 'observability', label: 'Ops, Cache & CDC' }
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'observability') loadObservability();
                }}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {errorMsg && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>BFF Connection Warning: {errorMsg} (Target: {BFF_BASE_URL})</Text>
          </View>
        )}

        {!bundle ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#38bdf8" />
            <Text style={styles.loadingText}>Connecting to Energy Matrix services...</Text>
          </View>
        ) : activeTab === 'observability' ? (
          <ObservabilityPanel
            data={obsData}
            onRefresh={loadObservability}
            onToggleFault={handleToggleFault}
          />
        ) : activeTab === 'csv' ? (
          <CsvInsightsPanel />
        ) : (
          <View style={styles.mfeCanvas}>
            {(activeTab === 'overview' || activeTab === 'solar') && (
              <View style={isWide && activeTab === 'overview' ? styles.colHalf : styles.colFull}>
                <SolarMeterMfe
                  telemetry={bundle.telemetry}
                  history={bundle.history}
                  compact={!isWide}
                />
              </View>
            )}

            {(activeTab === 'overview' || activeTab === 'alerts') && (
              <View style={isWide && activeTab === 'overview' ? styles.colHalf : styles.colFull}>
                <PeakAlertsMfe
                  telemetry={bundle.telemetry}
                  alerts={bundle.alerts}
                  onTrimLoads={handleTrimLoads}
                  onAcknowledgeAlert={handleAckAlert}
                  onTriggerSpikeDemo={handleTriggerSpike}
                  busy={busyAction}
                />
              </View>
            )}

            {(activeTab === 'overview' || activeTab === 'floors') && (
              <View style={styles.colFull}>
                <FloorChecklistMfe
                  floors={bundle.telemetry.floorLoads}
                  savings={bundle.savings}
                  totalKwhSavedToday={bundle.totalKwhSavedToday}
                  totalCostSavedToday={bundle.totalCostSavedToday}
                  simulatedHour={bundle.simulatedHour}
                  onSetFloorAcStatus={handleSetAcStatus}
                  onUpdateSchedule={handleUpdateSchedule}
                  busyFloorId={busyFloorId}
                />
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#030712'
  },
  scrollContent: {
    padding: 16,
    maxWidth: 1360,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
    paddingBottom: 40
  },
  topBar: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12
  },
  brandBlock: {
    gap: 4
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8
  },
  logo: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1e293b',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#f59e0b'
  },
  liveDotOn: {
    backgroundColor: '#10b981'
  },
  liveText: {
    color: '#e2e8f0',
    fontSize: 10,
    fontWeight: '800'
  },
  cachePill: {
    backgroundColor: '#172554',
    borderWidth: 1,
    borderColor: '#3b82f6',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999
  },
  cacheText: {
    color: '#bfdbfe',
    fontSize: 10,
    fontWeight: '700'
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  presetBtn: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9
  },
  presetBtnActive: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8'
  },
  presetText: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '700'
  },
  presetTextActive: {
    color: '#ffffff'
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  tabBtn: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10
  },
  tabBtnActive: {
    backgroundColor: '#1e293b',
    borderColor: '#38bdf8'
  },
  tabText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700'
  },
  tabTextActive: {
    color: '#38bdf8'
  },
  errorBanner: {
    backgroundColor: '#450a0a',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 12,
    padding: 12
  },
  errorText: {
    color: '#fecaca',
    fontSize: 12,
    fontWeight: '600'
  },
  loadingBox: {
    padding: 40,
    alignItems: 'center',
    gap: 12
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 13
  },
  mfeCanvas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14
  },
  colHalf: {
    flex: 1,
    minWidth: 440
  },
  colFull: {
    width: '100%'
  }
});
