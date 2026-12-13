import { Platform } from 'react-native';
import type {
  CsvElaborationReport,
  DashboardBundle,
  MfeModuleDescriptor,
  PeakAlert,
  TelemetrySnapshot
} from '@voltpulse/shared-types';

const DEFAULT_BASE_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';

export const BFF_BASE_URL =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_BFF_URL) || DEFAULT_BASE_URL;

export interface ObservabilityResponse {
  observability: {
    service: string;
    uptimeSeconds: number;
    latency: { avgMs: number; p95Ms: number; sampleCount: number };
    counters: Record<string, number>;
    componentHealth: Record<string, { status: string; [k: string]: unknown }>;
    systemAlerts: Array<{
      id: string;
      severity: string;
      code: string;
      message: string;
      createdAt: string;
    }>;
    recentLogs: Array<{
      timestamp: string;
      level: string;
      event: string;
      [k: string]: unknown;
    }>;
  };
  cache: {
    backend: string;
    entries: number;
    hits: number;
    misses: number;
    invalidations: number;
    hitRatePct: number;
    avgHitLatencyMs: number;
    avgMissLatencyMs: number;
  };
  eventBus: {
    mode: string;
    publishedCount: number;
    deliveredCount: number;
    cdcEventsProcessed: number;
    dlqSize: number;
    topics: Record<string, { bufferedEvents: number; partitionOffsets: number[] }>;
  };
  recentEvents: Array<{
    eventId: string;
    topic: string;
    partition: number;
    offset: number;
    source: string;
    timestamp: string;
  }>;
  recentCdcEvents: Array<{
    id: string;
    topic: string;
    aggregateId: string;
    eventType: string;
    publishedAt: string;
  }>;
  polyglot: {
    sqlEngine: string;
    nosqlEngine: string;
    telemetryDocsCount: number;
    cdcDocsCount: number;
  };
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<{ data: T; headers: Headers }> {
  const res = await fetch(`${BFF_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`BFF HTTP ${res.status}: ${text}`);
  }
  const data = (await res.json()) as T;
  return { data, headers: res.headers };
}

export async function fetchMfeManifest(): Promise<MfeModuleDescriptor[]> {
  const { data } = await fetchJson<{ microFrontends: MfeModuleDescriptor[] }>('/api/v1/mfe/manifest');
  return data.microFrontends;
}

export async function fetchDashboard(): Promise<DashboardBundle> {
  const { data } = await fetchJson<DashboardBundle>('/api/v1/dashboard');
  return data;
}

export async function fetchObservability(): Promise<ObservabilityResponse> {
  const { data } = await fetchJson<ObservabilityResponse>('/api/v1/system/observability');
  return data;
}

export async function analyzeCsvUpload(fileName: string, csvText: string): Promise<CsvElaborationReport> {
  const { data } = await fetchJson<{ report: unknown }>('/api/v1/csv/analyze', {
    method: 'POST',
    body: JSON.stringify({ fileName, csvText })
  });
  const report = normalizeCsvReport(data.report);
  if (!report) throw new Error('The BFF returned an invalid CSV analysis report.');
  return report;
}

export async function fetchLatestCsvReport(): Promise<CsvElaborationReport | null> {
  const { data } = await fetchJson<{ report: unknown }>('/api/v1/csv/latest');
  if (data.report === null) return null;
  const report = normalizeCsvReport(data.report);
  if (!report) throw new Error('The saved CSV analysis report has an unsupported format.');
  return report;
}

function normalizeCsvReport(value: unknown): CsvElaborationReport | null {
  const report = toRecord(value);
  if (!report) return null;
  const summary = toRecord(report.summary) || {};
  const legacyRows = Array.isArray(report.rows) ? report.rows : [];
  const rawSeries = Array.isArray(report.series) ? report.series : legacyRows;
  const series = rawSeries
    .map((value) => {
      const row = toRecord(value) || {};
      const timestamp = asString(row.timestamp);
      const hourMatch = timestamp.match(/(?:T|\s)(\d{2}):/);
      const timestampHour = new Date(timestamp).getHours();
      const parsedHour = hourMatch ? Number(hourMatch[1]) : Number.isFinite(timestampHour) ? timestampHour : 0;
      return {
        timestamp,
        hour: asNumber(row.hour, parsedHour),
        floorName: asString(row.floorName, asString(row.floor, 'Unknown floor')),
        solarKw: asNumber(row.solarKw, asNumber(row.solar_kw)),
        batteryKw: asNumber(row.batteryKw, asNumber(row.battery_kw)),
        gridKw: asNumber(row.gridKw, asNumber(row.grid_kw)),
        totalLoadKw: asNumber(row.totalLoadKw, asNumber(row.total_load_kw)),
        acStatus: asString(row.acStatus, asString(row.ac_status, 'UNKNOWN'))
      };
    })
    .sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp));
  const peakPoint = series.reduce(
    (peak, point) => (point.totalLoadKw > peak.totalLoadKw ? point : peak),
    { totalLoadKw: -1, timestamp: '' }
  );
  const threshold = asNumber(report.penaltyThresholdKw, asNumber(summary.penaltyThresholdKw, 420));
  const afterHoursPoints = series.filter((point) => (point.hour >= 20 || point.hour < 6) && point.acStatus === 'ON');
  const totalKwhConsumed = asNumber(summary.totalKwhConsumed, integrateSeries(series, 'totalLoadKw'));
  const totalSolarKwh = asNumber(summary.totalSolarKwh, integrateSeries(series, 'solarKw'));
  const estimatedWasteKwh = asNumber(
    summary.estimatedWasteKwh,
    afterHoursPoints.reduce((total, point) => total + point.totalLoadKw, 0)
  );
  const findings = Array.isArray(report.findings)
    ? report.findings
        .map(toCsvFinding)
        .filter((finding): finding is NonNullable<typeof finding> => finding !== null)
    : series.flatMap((point, index) => {
        const rowFindings: CsvElaborationReport['findings'] = [];
        if (point.totalLoadKw >= threshold) {
          rowFindings.push({
            id: `legacy-peak-${index + 1}`,
            severity: 'CRITICAL',
            category: 'PEAK_BREACH',
            timestamp: point.timestamp,
            floorName: point.floorName,
            title: 'Demand threshold reached',
            detail: `${point.totalLoadKw} kW is at or above the ${threshold} kW threshold.`,
            kwValue: point.totalLoadKw
          });
        }
        if ((point.hour >= 20 || point.hour < 6) && point.acStatus === 'ON') {
          rowFindings.push({
            id: `legacy-after-hours-${index + 1}`,
            severity: 'WARNING',
            category: 'AFTER_HOURS_WASTE',
            timestamp: point.timestamp,
            floorName: point.floorName,
            title: 'Air conditioning active after hours',
            detail: `${point.totalLoadKw} kW recorded with AC ON.`,
            kwValue: point.totalLoadKw
          });
        }
        return rowFindings;
      });
  const recommendations = (Array.isArray(report.recommendations) ? report.recommendations : [])
    .map((item, index) => {
      if (typeof item === 'string') {
        return {
          id: `legacy-rec-${index + 1}`,
          floorName: 'Building',
          action: item,
          expectedKwhSaved: 0,
          rationale: 'Recommendation from the saved analysis.'
        };
      }
      const recommendation = toRecord(item);
      if (!recommendation) return null;
      return {
        id: asString(recommendation.id, `rec-${index + 1}`),
        floorName: asString(recommendation.floorName, 'Building'),
        action: asString(recommendation.action),
        expectedKwhSaved: asNumber(recommendation.expectedKwhSaved),
        rationale: asString(recommendation.rationale)
      };
    })
    .filter((recommendation): recommendation is NonNullable<typeof recommendation> => recommendation !== null);
  const previewRows = Array.isArray(report.previewRows)
    ? report.previewRows.filter(isRowValues).slice(0, 20)
    : legacyRows.slice(0, 20).map((value) => {
        const row = toRecord(value) || {};
        return {
          timestamp: asString(row.timestamp),
          floor: asString(row.floorName, asString(row.floor)),
          solar_kw: asNumber(row.solarKw, asNumber(row.solar_kw)),
          battery_kw: asNumber(row.batteryKw, asNumber(row.battery_kw)),
          grid_kw: asNumber(row.gridKw, asNumber(row.grid_kw)),
          total_load_kw: asNumber(row.totalLoadKw, asNumber(row.total_load_kw)),
          ac_status: asString(row.acStatus, asString(row.ac_status))
        };
      });

  return {
    id: asString(report.id, 'csv-legacy'),
    fileName: asString(report.fileName, 'campus-meter.csv'),
    analyzedAt: asString(report.analyzedAt, new Date().toISOString()),
    rowCount: asNumber(report.rowCount, series.length),
    penaltyThresholdKw: threshold,
    summary: {
      peakLoadKw: asNumber(summary.peakLoadKw, Math.max(0, peakPoint.totalLoadKw)),
      peakTimestamp: asString(summary.peakTimestamp, peakPoint.timestamp),
      avgSolarKw: asNumber(summary.avgSolarKw, averageField(series, 'solarKw')),
      avgGridKw: asNumber(summary.avgGridKw, averageField(series, 'gridKw')),
      totalKwhConsumed,
      totalSolarKwh,
      solarOffsetPct: asNumber(summary.solarOffsetPct, totalKwhConsumed > 0 ? (totalSolarKwh / totalKwhConsumed) * 100 : 0),
      penaltyBreachCount: asNumber(summary.penaltyBreachCount),
      afterHoursWasteRows: asNumber(summary.afterHoursWasteRows, afterHoursPoints.length),
      estimatedWasteKwh,
      estimatedDailySavingsUsd: asNumber(summary.estimatedDailySavingsUsd),
      estimatedMonthlySavingsUsd: asNumber(summary.estimatedMonthlySavingsUsd)
    },
    narrativeParagraphs: Array.isArray(report.narrativeParagraphs)
      ? report.narrativeParagraphs.filter((item): item is string => typeof item === 'string')
      : [],
    recommendations,
    findings: findings.slice(0, 100),
    series,
    previewRows
  };
}

function toCsvFinding(value: unknown): CsvElaborationReport['findings'][number] | null {
  const finding = toRecord(value);
  if (!finding) return null;
  const severity = finding.severity;
  const category = finding.category;
  if (
    (severity !== 'INFO' && severity !== 'WARNING' && severity !== 'CRITICAL') ||
    (category !== 'PEAK_BREACH' && category !== 'AFTER_HOURS_WASTE' && category !== 'SOLAR_OPPORTUNITY')
  ) {
    return null;
  }
  return {
    id: asString(finding.id),
    severity,
    category,
    timestamp: asString(finding.timestamp),
    floorName: asString(finding.floorName),
    title: asString(finding.title),
    detail: asString(finding.detail),
    kwValue: asNumber(finding.kwValue)
  };
}

function toRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function averageField(rows: CsvElaborationReport['series'], key: 'solarKw' | 'gridKw'): number {
  return rows.length ? Number((rows.reduce((sum, row) => sum + row[key], 0) / rows.length).toFixed(1)) : 0;
}

function integrateSeries(rows: CsvElaborationReport['series'], key: 'solarKw' | 'totalLoadKw'): number {
  let total = 0;
  for (let index = 1; index < rows.length; index += 1) {
    const previous = rows[index - 1];
    const current = rows[index];
    const hours = (Date.parse(current.timestamp) - Date.parse(previous.timestamp)) / 3_600_000;
    if (hours > 0) total += ((previous[key] + current[key]) / 2) * hours;
  }
  return Number(total.toFixed(1));
}

function isRowValues(value: unknown): value is Record<string, string | number> {
  const row = toRecord(value);
  return Boolean(row && Object.values(row).every((item) => typeof item === 'string' || typeof item === 'number'));
}

export async function setFloorAcStatus(floorId: string, acStatus: 'ON' | 'ECO' | 'OFF') {
  return fetchJson('/api/v1/floors/' + floorId + '/ac-status', {
    method: 'POST',
    body: JSON.stringify({ acStatus })
  });
}

export async function updateAcSchedule(floorId: string, scheduledOffTime: string, enabled: boolean) {
  return fetchJson('/api/v1/floors/' + floorId + '/ac-schedule', {
    method: 'PUT',
    body: JSON.stringify({ scheduledOffTime, enabled })
  });
}

export async function trimNonEssentialLoads(): Promise<TelemetrySnapshot> {
  const { data } = await fetchJson<{ telemetry: TelemetrySnapshot }>('/api/v1/loads/trim', {
    method: 'POST',
    body: JSON.stringify({})
  });
  return data.telemetry;
}

export async function acknowledgeAlert(alertId: string): Promise<PeakAlert> {
  const { data } = await fetchJson<{ alert: PeakAlert }>(`/api/v1/alerts/${alertId}/ack`, {
    method: 'POST',
    body: JSON.stringify({})
  });
  return data.alert;
}

export async function triggerPeakSpikeDemo(): Promise<TelemetrySnapshot> {
  const { data } = await fetchJson<{ telemetry: TelemetrySnapshot }>('/api/v1/demo/spike', {
    method: 'POST',
    body: JSON.stringify({})
  });
  return data.telemetry;
}

export async function setSimulatedHourViaGraphQL(hour: number): Promise<TelemetrySnapshot> {
  const { data } = await fetchJson<{ data: { setSimulatedHour: TelemetrySnapshot } }>('/graphql', {
    method: 'POST',
    body: JSON.stringify({
      query: 'mutation SetHour($hour: Int!) { setSimulatedHour(hour: $hour) { id simulatedHour totalLoadKw } }',
      variables: { hour }
    })
  });
  return data.data.setSimulatedHour;
}

export async function toggleObservabilityFault(degraded: boolean) {
  const { data } = await fetchJson('/api/v1/demo/fault', {
    method: 'POST',
    body: JSON.stringify({ degraded })
  });
  return data;
}
