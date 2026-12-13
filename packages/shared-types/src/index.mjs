export const TOPICS = Object.freeze({
  TELEMETRY_LIVE: 'energy.telemetry.live',
  PEAK_TARIFF_ALERTS: 'energy.alerts.peak_tariff',
  CDC_FLOOR_CHANGES: 'cdc.sql.floors',
  CDC_SCHEDULE_CHANGES: 'cdc.sql.ac_schedules',
  CACHE_INVALIDATION: 'system.cache.invalidate',
  SYSTEM_OBSERVABILITY: 'system.observability.alerts',
  CSV_ANALYZED: 'energy.csv.analyzed'
});

export const MFE_REGISTRY = Object.freeze([
  {
    id: 'mfe-solar-meter',
    name: '@voltpulse/mfe-solar-meter',
    title: 'Solar vs. Grid Meter',
    route: 'solar',
    version: '1.0.0',
    bffEndpoints: ['/api/v1/telemetry/live', '/graphql#SolarTelemetry', '/api/v1/stream'],
    capabilities: ['live-charts', 'source-breakdown', 'battery-soc']
  },
  {
    id: 'mfe-peak-alerts',
    name: '@voltpulse/mfe-peak-alerts',
    title: 'Peak-Tariff Alerts',
    route: 'alerts',
    version: '1.0.0',
    bffEndpoints: ['/api/v1/alerts/peak', '/api/v1/loads/trim', '/graphql#PeakAlerts'],
    capabilities: ['spike-warning', 'load-shedding', 'incident-ack']
  },
  {
    id: 'mfe-floor-checklist',
    name: '@voltpulse/mfe-floor-checklist',
    title: 'After-Hours Checklist',
    route: 'floors',
    version: '1.0.0',
    bffEndpoints: ['/api/v1/floors/after-hours', '/api/v1/floors/:id/ac-schedule', '/graphql#FloorChecklist'],
    capabilities: ['after-hours-audit', 'ac-scheduler', 'kwh-savings-log']
  },
  {
    id: 'mfe-csv-insights',
    name: '@voltpulse/mfe-csv-insights',
    title: 'CSV Upload & Insights',
    route: 'csv',
    version: '1.0.0',
    bffEndpoints: ['/api/v1/csv/analyze', '/api/v1/csv/latest', '/api/v1/csv/apply-recommendations'],
    capabilities: ['csv-upload', 'automated-elaboration', 'anomaly-charts']
  }
]);

export const GRAPHQL_SDL = `
  type FloorLoad {
    floorId: ID!
    floorNumber: Int!
    floorName: String!
    kw: Float!
    hvacKw: Float!
    lightingKw: Float!
    equipmentKw: Float!
    acStatus: String!
    essentialOnly: Boolean!
    heavyAfterHours: Boolean!
    scheduledOffTime: String!
    scheduleEnabled: Boolean!
    estimatedDailyKwhSaving: Float!
  }

  type TelemetrySnapshot {
    id: ID!
    buildingId: ID!
    buildingName: String!
    timestamp: String!
    solarKw: Float!
    batteryKw: Float!
    batterySocPct: Float!
    gridKw: Float!
    totalLoadKw: Float!
    penaltyThresholdKw: Float!
    utilizationPct: Float!
    tariffTier: String!
    tariffRatePerKwh: Float!
    isPeakWarning: Boolean!
    floorLoads: [FloorLoad!]!
  }

  type PeakAlert {
    id: ID!
    buildingId: ID!
    severity: String!
    category: String!
    title: String!
    message: String!
    metricValue: Float!
    thresholdValue: Float!
    status: String!
    createdAt: String!
  }

  type DailySaving {
    id: ID!
    floorId: ID!
    floorName: String!
    dateIso: String!
    kwhSaved: Float!
    costSavedUsd: Float!
    co2AvoidedKg: Float!
    actionSource: String!
  }

  type DashboardBundle {
    telemetry: TelemetrySnapshot!
    history: [TelemetrySnapshot!]!
    alerts: [PeakAlert!]!
    savings: [DailySaving!]!
    totalKwhSavedToday: Float!
    totalCostSavedToday: Float!
    simulatedHour: Int!
    cacheHit: Boolean!
  }

  type Query {
    dashboard(buildingId: ID): DashboardBundle!
    telemetryLive(buildingId: ID): TelemetrySnapshot!
    peakAlerts(buildingId: ID): [PeakAlert!]!
    afterHoursFloors(buildingId: ID): [FloorLoad!]!
  }

  type Mutation {
    scheduleAcShutdown(floorId: ID!, offTime: String!, enabled: Boolean!): FloorLoad!
    setFloorAcStatus(floorId: ID!, acStatus: String!): FloorLoad!
    trimNonEssentialLoads(buildingId: ID!): TelemetrySnapshot!
    acknowledgeAlert(alertId: ID!): PeakAlert!
    triggerPeakSpikeDemo(buildingId: ID!): TelemetrySnapshot!
    setSimulatedHour(hour: Int!): TelemetrySnapshot!
  }
`;
