export interface MfeModuleDescriptor {
  id: string;
  name: string;
  title: string;
  route: 'solar' | 'alerts' | 'floors' | 'csv';
  version: string;
  bffEndpoints: string[];
  capabilities: string[];
}

export interface CsvDataPoint {
  timestamp: string;
  hour: number;
  floorName: string;
  solarKw: number;
  batteryKw: number;
  gridKw: number;
  totalLoadKw: number;
  acStatus: string;
}

export interface CsvFinding {
  id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category: 'PEAK_BREACH' | 'AFTER_HOURS_WASTE' | 'SOLAR_OPPORTUNITY';
  timestamp: string;
  floorName: string;
  title: string;
  detail: string;
  kwValue: number;
}

export interface CsvElaborationReport {
  id: string;
  fileName: string;
  analyzedAt: string;
  rowCount: number;
  penaltyThresholdKw: number;
  summary: {
    peakLoadKw: number;
    peakTimestamp: string;
    avgSolarKw: number;
    avgGridKw: number;
    totalKwhConsumed: number;
    totalSolarKwh: number;
    solarOffsetPct: number;
    penaltyBreachCount: number;
    afterHoursWasteRows: number;
    estimatedWasteKwh: number;
    estimatedDailySavingsUsd: number;
    estimatedMonthlySavingsUsd: number;
  };
  narrativeParagraphs: string[];
  recommendations: Array<{
    id: string;
    floorName: string;
    action: string;
    expectedKwhSaved: number;
    rationale: string;
  }>;
  findings: CsvFinding[];
  series: CsvDataPoint[];
  previewRows: Array<Record<string, string | number>>;
}

export interface FloorLoad {
  floorId: string;
  floorNumber: number;
  floorName: string;
  kw: number;
  hvacKw: number;
  lightingKw: number;
  equipmentKw: number;
  acStatus: 'ON' | 'ECO' | 'OFF';
  essentialOnly: boolean;
  heavyAfterHours: boolean;
  heavyDrawThresholdKw: number;
  scheduledOffTime: string;
  scheduleEnabled: boolean;
  estimatedDailyKwhSaving: number;
}

export interface TelemetrySnapshot {
  id: string;
  buildingId: string;
  buildingName: string;
  timestamp: string;
  solarKw: number;
  batteryKw: number;
  batterySocPct: number;
  gridKw: number;
  totalLoadKw: number;
  penaltyThresholdKw: number;
  utilizationPct: number;
  tariffTier: string;
  tariffRatePerKwh: number;
  isPeakWarning: boolean;
  simulatedHour: number;
  floorLoads: FloorLoad[];
}

export interface PeakAlert {
  id: string;
  buildingId: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category: 'PEAK_TARIFF' | 'AFTER_HOURS_LOAD' | 'SYSTEM_HEALTH';
  title: string;
  message: string;
  metricValue: number;
  thresholdValue: number;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string | null;
}

export interface DailySaving {
  id: string;
  floorId: string;
  floorName?: string;
  dateIso: string;
  kwhSaved: number;
  costSavedUsd: number;
  co2AvoidedKg: number;
  actionSource: string;
  createdAt: string;
}

export interface DashboardBundle {
  telemetry: TelemetrySnapshot;
  history: TelemetrySnapshot[];
  alerts: PeakAlert[];
  savings: DailySaving[];
  totalKwhSavedToday: number;
  totalCostSavedToday: number;
  simulatedHour: number;
  cacheMeta?: {
    hit: boolean;
    backend: string;
    latencyMs: number;
    ttlSeconds: number;
  };
}

export declare const TOPICS: {
  readonly TELEMETRY_LIVE: string;
  readonly PEAK_TARIFF_ALERTS: string;
  readonly CDC_FLOOR_CHANGES: string;
  readonly CDC_SCHEDULE_CHANGES: string;
  readonly CACHE_INVALIDATION: string;
  readonly SYSTEM_OBSERVABILITY: string;
  readonly CSV_ANALYZED: string;
};

export declare const MFE_REGISTRY: readonly MfeModuleDescriptor[];
export declare const GRAPHQL_SDL: string;
