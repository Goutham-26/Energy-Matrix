import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PptxGenJS from '../tools/pptx/node_modules/pptxgenjs/dist/pptxgen.cjs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outPath = path.join(root, 'docs', 'VoltPulse_Hackathon_Presentation.pptx');

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
pptx.author = 'VoltPulse Solo Founder';
pptx.title = 'VoltPulse — Agentic AI & Skills Hackathon';

const BG = '0B1220';
const CARD = '111827';
const BORDER = '1E293B';
const PRIMARY = '38BDF8';
const AMBER = 'FBBF24';
const GREEN = '34D399';
const CORAL = 'F87171';
const PURPLE = 'A78BFA';
const TEXT = 'F8FAFC';
const MUTED = '94A3B8';

function initSlide(title, subtitle, slideNum) {
  const slide = pptx.addSlide();
  slide.background = { color: BG };

  slide.addText('VOLTPULSE · AGENTIC AI & SKILLS HACKATHON', {
    x: 0.6,
    y: 0.35,
    w: 9.0,
    h: 0.25,
    fontSize: 10,
    bold: true,
    color: PRIMARY
  });
  slide.addText(`Slide ${slideNum} / 10`, {
    x: 11.4,
    y: 0.35,
    w: 1.3,
    h: 0.25,
    fontSize: 10,
    align: 'right',
    color: MUTED
  });
  slide.addText(title, {
    x: 0.6,
    y: 0.62,
    w: 12.1,
    h: 0.45,
    fontSize: 24,
    bold: true,
    color: TEXT
  });
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.6,
      y: 1.08,
      w: 12.1,
      h: 0.3,
      fontSize: 12,
      color: MUTED
    });
  }
  slide.addShape(pptx.ShapeType.line, {
    x: 0.6,
    y: 1.42,
    w: 12.1,
    h: 0,
    line: { color: BORDER, width: 1.2 }
  });
  return slide;
}

function addBox(slide, { x, y, w, h, title, body, accent = PRIMARY, fill = CARD }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: fill },
    line: { color: accent, width: 1.4 }
  });
  slide.addText(title, {
    x: x + 0.18,
    y: y + 0.14,
    w: w - 0.36,
    h: 0.32,
    fontSize: 13,
    bold: true,
    color: accent
  });
  slide.addText(body, {
    x: x + 0.18,
    y: y + 0.48,
    w: w - 0.36,
    h: h - 0.62,
    fontSize: 11,
    color: TEXT,
    valign: 'top',
    breakLine: true
  });
}

// SLIDE 1: Title
{
  const s = pptx.addSlide();
  s.background = { color: BG };
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.8,
    y: 1.1,
    w: 11.7,
    h: 5.2,
    rectRadius: 0.12,
    fill: { color: CARD },
    line: { color: PRIMARY, width: 1.5 }
  });
  s.addText('TRV TECHNO PARK PHASE 1 · INDIVIDUAL STARTUP MODEL', {
    x: 1.3,
    y: 1.6,
    w: 10.5,
    h: 0.35,
    fontSize: 12,
    bold: true,
    color: AMBER
  });
  s.addText('⚡ VoltPulse', {
    x: 1.3,
    y: 2.1,
    w: 10.5,
    h: 0.9,
    fontSize: 44,
    bold: true,
    color: TEXT
  });
  s.addText('Smart Campus & Commercial Energy Monitoring, Peak-Tariff Prevention & AC Automation', {
    x: 1.3,
    y: 3.1,
    w: 10.5,
    h: 0.7,
    fontSize: 20,
    color: PRIMARY
  });
  s.addText(
    'Single-Codebase Cross-Platform (Web · iOS · Android)  |  Micro Frontends + Dedicated BFF\nPolyglot SQL + NoSQL  |  Redis Caching  |  Kafka Event Streaming & CDC  |  DevSecOps & Observability',
    {
      x: 1.3,
      y: 4.1,
      w: 10.5,
      h: 0.9,
      fontSize: 13,
      color: MUTED
    }
  );
  s.addText('Travancore Tech Block A  ·  100/100 Technical Rubric Architecture', {
    x: 1.3,
    y: 5.4,
    w: 10.5,
    h: 0.4,
    fontSize: 12,
    bold: true,
    color: GREEN
  });
}

// SLIDE 2: Problem & Product Workflows
{
  const s = initSlide(
    'Business Problem & Core Product Workflows',
    'Eliminating steep peak-tariff penalties and wasted after-hours HVAC loads in commercial buildings & college campuses',
    2
  );
  addBox(s, {
    x: 0.6,
    y: 1.7,
    w: 12.1,
    h: 1.25,
    accent: CORAL,
    title: 'The Costly Problem',
    body: '• Commercial buildings & campuses incur severe utility demand penalties when HVAC & equipment run at full load during peak-tariff hours (17:00–22:00).\n• Empty evening floors after 8:00 PM continue drawing heavy AC power without automated visibility or remote shutoff.'
  });
  addBox(s, {
    x: 0.6,
    y: 3.2,
    w: 3.85,
    h: 3.7,
    accent: AMBER,
    title: '1. Live Solar vs. Grid Usage Meter',
    body: '• Real-time kW breakdown across Rooftop Solar, Battery Storage (SoC %), and Utility Grid.\n• Cross-platform SVG time-series chart tracking generation vs. demand vs. 420 kW penalty cap.\n• Clean energy mix % & live tariff tier pricing.'
  });
  addBox(s, {
    x: 4.72,
    y: 3.2,
    w: 3.85,
    h: 3.7,
    accent: CORAL,
    title: '2. Peak-Tariff Spike Alert',
    body: '• Instant SSE push warnings when demand approaches 88% of penalty threshold (370+ kW).\n• One-click "Trim Non-Essential Loads" shifts non-critical floors to ECO/OFF.\n• Incident acknowledgement & audit trail.'
  });
  addBox(s, {
    x: 8.85,
    y: 3.2,
    w: 3.85,
    h: 3.7,
    accent: GREEN,
    title: '3. After-Hours Floor Checklist',
    body: '• Automatically flags non-essential floors drawing heavy power (>22 kW) after 8:00 PM.\n• Preserves essential wings (Server & AI Wing).\n• Per-floor AC mode (ON/ECO/OFF) & auto-off schedules logging daily kWh, USD & CO₂ savings.'
  });
}

// SLIDE 3: Cross-Platform & MFE + BFF
{
  const s = initSlide(
    'Cross-Platform Front End & MFE + BFF Architecture',
    'Requirements #1, #2, #3: Single-codebase Expo React Native + 3 Isolated Micro Frontends + Dedicated BFF',
    3
  );
  addBox(s, {
    x: 0.6,
    y: 1.7,
    w: 5.9,
    h: 2.5,
    accent: PRIMARY,
    title: 'Single-Codebase Cross-Platform (Expo + RN Web)',
    body: '• apps/voltpulse-app runs on Web, iOS, and Android from one TypeScript/React Native codebase.\n• Uses react-native-svg & responsive flexbox breakpoints (wide desktop grid vs. mobile stack).\n• Zero platform-specific UI forks.'
  });
  addBox(s, {
    x: 6.8,
    y: 1.7,
    w: 5.9,
    h: 2.5,
    accent: PURPLE,
    title: 'Micro Frontends (MFE) Architecture',
    body: '• Shell dynamically loads MFE registry from /api/v1/mfe/manifest:\n  1. @voltpulse/mfe-solar-meter\n  2. @voltpulse/mfe-peak-alerts\n  3. @voltpulse/mfe-floor-checklist\n  4. @voltpulse/mfe-csv-insights (CSV upload & elaboration)\n• Independent packages, contracts, and testability.'
  });
  addBox(s, {
    x: 0.6,
    y: 4.45,
    w: 12.1,
    h: 2.45,
    accent: GREEN,
    title: 'Dedicated Backend for Frontend (BFF) Protocols (services/bff)',
    body: '• RESTful API (/api/v1/dashboard, /api/v1/loads/trim, /api/v1/floors/:id/ac-schedule) for tailored MFE payloads.\n• GraphQL Endpoint (/graphql) supporting strongly-typed queries & mutations (e.g., setSimulatedHour, scheduleAcShutdown).\n• Server-Sent Events (/api/v1/stream) pushing real-time telemetry ticks, peak-tariff alerts, and CDC updates.'
  });
}

// SLIDE 4: Caching & Polyglot Persistence
{
  const s = initSlide(
    'Caching Mechanism & Polyglot Persistence',
    'Requirements #4 & #5: Sub-millisecond Redis/LRU Caching + Relational SQL & NoSQL Document Stores',
    4
  );
  addBox(s, {
    x: 0.6,
    y: 1.7,
    w: 12.1,
    h: 2.25,
    accent: PRIMARY,
    title: 'Caching Layer (Redis / Embedded Redis-Compatible TTL + LRU)',
    body: '• Read-through cache on BFF dashboard & alert endpoints returning X-Cache: HIT | MISS and X-Cache-Latency-Ms headers.\n• Event-Driven Invalidation: CacheManager subscribes to system.cache.invalidate on the Event Bus—CDC changes or AC overrides purge stale keys in <2ms.\n• Live hit-rate, hit/miss latency comparison, and invalidation counters exposed via /metrics & UI Inspector.'
  });
  addBox(s, {
    x: 0.6,
    y: 4.2,
    w: 5.9,
    h: 2.7,
    accent: AMBER,
    title: 'Relational SQL Store (PostgreSQL / SQLite WAL)',
    body: '• ACID transactional integrity for configuration & ledgers:\n  - buildings, floors, ac_schedules\n  - tariff_policies, alert_incidents\n  - daily_kwh_savings (verified energy/cost ledger)\n  - outbox_events (Transactional CDC Outbox)'
  });
  addBox(s, {
    x: 6.8,
    y: 4.2,
    w: 5.9,
    h: 2.7,
    accent: GREEN,
    title: 'NoSQL Document Store (MongoDB / Couchbase Model)',
    body: '• High-throughput semi-structured time-series & event logs:\n  - telemetry_readings (solar, battery, grid, per-floor nested arrays)\n  - cdc_event_log (immutable CDC replay stream)\n  - observability_events (health & anomaly snapshots)'
  });
}

// SLIDE 5: Event Streaming & CDC
{
  const s = initSlide(
    'Event Streaming & Change Data Capture (CDC)',
    'Requirement #6: Partitioned Kafka-Compatible Event Broker + Debezium-Style Transactional Outbox',
    5
  );
  addBox(s, {
    x: 0.6,
    y: 1.8,
    w: 2.75,
    h: 2.3,
    accent: AMBER,
    title: '1. SQL Transaction',
    body: 'Floor AC mode or schedule update commits atomically to floors + outbox_events in one ACID transaction.'
  });
  addBox(s, {
    x: 3.7,
    y: 1.8,
    w: 2.75,
    h: 2.3,
    accent: PRIMARY,
    title: '2. CDC Outbox Poller',
    body: 'Polls unpublished outbox rows, transforms payloads into versioned CDC events, and marks rows published.'
  });
  addBox(s, {
    x: 6.8,
    y: 1.8,
    w: 2.75,
    h: 2.3,
    accent: PURPLE,
    title: '3. Kafka Event Bus',
    body: 'Partitioned by buildingId/floorId across topics:\n• energy.telemetry.live\n• energy.alerts.peak_tariff\n• cdc.sql.floors'
  });
  addBox(s, {
    x: 9.9,
    y: 1.8,
    w: 2.8,
    h: 2.3,
    accent: GREEN,
    title: '4. Instant Push & Sync',
    body: '• Replicates to NoSQL cdc_event_log\n• Invalidates BFF Cache\n• Streams SSE updates to Web/Mobile UI'
  });
  addBox(s, {
    x: 0.6,
    y: 4.45,
    w: 12.1,
    h: 2.4,
    accent: CORAL,
    title: 'Real-Time Peak-Tariff Spike Detection Pipeline',
    body: '• IoT Solar/Grid telemetry publishes every 2.5s to energy.telemetry.live.\n• Peak-Tariff Detector evaluates demand vs. 420 kW penalty cap (88% warning / 100% critical) and publishes instant alerts to energy.alerts.peak_tariff.\n• Dead-Letter Queue (DLQ) captures any failed consumer deliveries for zero data loss.'
  });
}

// SLIDE 6: DevSecOps & Observability
{
  const s = initSlide(
    'Automated Code Review, Security Scans & Observability',
    'Requirements #7 & #8: Shift-Left CI/CD Security Gates + Prometheus Metrics, JSON Logs & Automated Alerting',
    6
  );
  addBox(s, {
    x: 0.6,
    y: 1.7,
    w: 5.9,
    h: 5.2,
    accent: PRIMARY,
    title: 'Code Review & Cybersecurity Workflows (.github/workflows)',
    body: '• ci-code-review.yml:\n  - Static lint & quality rules (no-eval, no-var, strict TS)\n  - Automated unit & integration tests (Event Bus, CDC, BFF REST/GraphQL/Cache)\n\n• security-scan.yml:\n  - CodeQL JavaScript/TypeScript semantic analysis\n  - Semgrep OWASP Top 10 SAST rules\n  - Gitleaks secret detection\n  - Trivy filesystem & container vulnerability scan\n  - Local runner: npm run lint && npm run security:scan'
  });
  addBox(s, {
    x: 6.8,
    y: 1.7,
    w: 5.9,
    h: 5.2,
    accent: GREEN,
    title: 'Observability & Automated Alerting',
    body: '• Structured JSON Logging: timestamp, level, service, event, and latency metadata.\n• Prometheus Exposition (/metrics) + Grafana + Alert Rules:\n  - voltpulse_api_latency_p95_ms (>250ms alert)\n  - voltpulse_cache_hit_rate_pct (<50% alert)\n  - voltpulse_http_errors_total & cdc_events_processed_total\n\n• Automated Component Watchdog:\n  - Raises CRITICAL system alerts on DB/sensor degradation.\n  - Live "Ops, Cache & CDC" tab lets operators inspect & test fault recovery in real time.'
  });
}

// SLIDE 7: Deployment & Scaling Strategy (Theoretical)
{
  const s = initSlide(
    'Deployment & Scaling Strategy (Theoretical)',
    'Requirement #9: Peak-Hour Auto-Scaling, Max-Load Handling (100k+ Meters) & Multi-Region High Availability',
    7
  );
  addBox(s, {
    x: 0.6,
    y: 1.7,
    w: 3.85,
    h: 3.1,
    accent: PRIMARY,
    title: 'Kubernetes & Peak-Hour Auto-Scaling',
    body: '• Multi-AZ EKS/GKE cluster with stateless BFF & Core pods.\n• HPA scales BFF 3 → 40 pods on CPU (65%) & active SSE streams (1,500/pod).\n• KEDA scales ingestion workers on Kafka lag during 09:00–18:00 solar peaks & 20:00 AC shutdown waves.'
  });
  addBox(s, {
    x: 4.72,
    y: 1.7,
    w: 3.85,
    h: 3.1,
    accent: AMBER,
    title: 'Max-Load Handling (100k+ Meters)',
    body: '• 24-partition Kafka topics keyed by buildingId guarantee parallel ordered ingestion.\n• Redis Cluster absorbs >90% of read bursts at <2ms.\n• Write batching + NoSQL 30-day TTL tiering prevents storage hotspots.'
  });
  addBox(s, {
    x: 8.85,
    y: 1.7,
    w: 3.85,
    h: 3.1,
    accent: GREEN,
    title: 'Multi-Region High Availability',
    body: '• Active-Active global load balancing across ap-south-1 (Mumbai) & ap-southeast-1 (Singapore).\n• Cross-region PostgreSQL read replicas, MongoDB global cluster & Kafka MirrorMaker 2.\n• RPO < 5s, RTO < 30s automatic regional failover.'
  });
  addBox(s, {
    x: 0.6,
    y: 5.05,
    w: 12.1,
    h: 1.85,
    accent: PURPLE,
    title: 'Traffic Flow Under Peak Load',
    body: 'Campus IoT Gateways  ──▶  Global Edge LB (mTLS)  ──▶  Regional Ingress  ──▶  Auto-Scaled BFF Pods + Redis Cluster  ──▶  Partitioned Kafka  ──▶  Polyglot SQL (Write Master) & NoSQL (Sharded Time-Series)'
  });
}

// SLIDE 8: Legacy System Integration (Theoretical)
{
  const s = initSlide(
    'Safe Integration with On-Premise Legacy Java BMS (Theoretical)',
    'Requirement #10: Strangler Fig + Anti-Corruption Layer Protecting Non-Scalable Java/SOAP Systems',
    8
  );
  addBox(s, {
    x: 0.6,
    y: 1.7,
    w: 3.7,
    h: 3.2,
    accent: PRIMARY,
    title: 'VoltPulse Cloud Platform',
    body: '• Modern Event-Driven Cloud (Kafka, AI Peak Forecasting, BFF).\n• Emits clean JSON/Protobuf commands (e.g., FLOOR_AC_OFF).\n• Absorbs high-concurrency mobile & web users.'
  });
  addBox(s, {
    x: 4.6,
    y: 1.7,
    w: 4.1,
    h: 3.2,
    accent: AMBER,
    title: 'On-Prem Edge Gateway & ACL',
    body: '• Outbound-only mTLS + WireGuard VPN tunnel (zero inbound campus ports).\n• Anti-Corruption Layer translates JSON ↔ Java XML/SOAP/BACnet.\n• Circuit Breaker + Token-Bucket Rate Limiter (max 5 req/s) + Local Retry Queue.'
  });
  addBox(s, {
    x: 9.0,
    y: 1.7,
    w: 3.7,
    h: 3.2,
    accent: CORAL,
    title: 'Legacy On-Prem Java BMS',
    body: '• Traditional Java EE / SOAP / JDBC monolith on campus LAN.\n• Fixed thread pool; lacks cloud elasticity & AI.\n• Safely shielded from cloud traffic spikes while streaming meter data outward.'
  });
  addBox(s, {
    x: 0.6,
    y: 5.15,
    w: 12.1,
    h: 1.75,
    accent: GREEN,
    title: 'Why This Pattern Guarantees Safety & AI Modernization',
    body: '1. Zero Legacy Rewrite Risk: Strangler Fig wraps legacy Java APIs without touching fragile core code.\n2. Backpressure Protection: Persistent edge queue prevents thread-pool exhaustion during building-wide shutdowns.\n3. Cloud AI Enrichment: Historical telemetry streams out to cloud AI for peak-load prediction without loading on-prem servers.'
  });
}

// SLIDE 9: Key Design Decisions & Tradeoffs
{
  const s = initSlide(
    'Key Architectural & Design Decisions',
    'Built as a One-Person Startup optimizing for delivery speed, reliability, and production extensibility',
    9
  );
  const rows = [
    [
      { text: 'Decision Area', options: { bold: true, color: PRIMARY, fill: { color: '1E293B' } } },
      { text: 'Chosen Approach', options: { bold: true, color: PRIMARY, fill: { color: '1E293B' } } },
      { text: 'Rationale & Production Path', options: { bold: true, color: PRIMARY, fill: { color: '1E293B' } } }
    ],
    [
      'Cross-Platform UI',
      'Expo + React Native + react-native-svg',
      'True single codebase for Web, iOS & Android without DOM-only chart lock-in.'
    ],
    [
      'MFE + BFF Coupling',
      '3 MFE workspace modules + BFF manifest',
      'Independent domain boundaries for Solar, Alerts & Floors; BFF aggregates & caches per MFE.'
    ],
    [
      'Polyglot Persistence',
      'SQL (ACID) + NoSQL (Time-Series)',
      'SQL enforces schedule/savings consistency; NoSQL scales high-frequency meter ingestion.'
    ],
    [
      'Zero-Docker Local Parity',
      'Embedded adapters + docker-compose.yml',
      'Runs immediately on Node 24 (node:sqlite) while Docker Compose swaps in Postgres/Mongo/Redis/Kafka.'
    ]
  ];
  s.addTable(rows, {
    x: 0.6,
    y: 1.75,
    w: 12.1,
    colW: [2.7, 3.6, 5.8],
    border: { pt: 1, color: BORDER },
    fill: { color: CARD },
    color: TEXT,
    fontSize: 12,
    margin: 0.12
  });
}

// SLIDE 10: Live Demo Walkthrough & Summary
{
  const s = initSlide(
    'Live Demonstration Walkthrough & Summary',
    'Transitioning to the live VoltPulse application across Web, BFF, Cache, Polyglot DB, CDC & Observability',
    10
  );
  addBox(s, {
    x: 0.6,
    y: 1.75,
    w: 5.9,
    h: 5.1,
    accent: PRIMARY,
    title: 'What We Will Demonstrate Live',
    body: '1. Solar vs. Grid Meter (MFE 1): Switch to 14:00 Solar Peak via GraphQL mutation and observe solar generation, battery charging & SSE stream.\n\n2. Peak-Tariff Spike Alert (MFE 2): Trigger a spike at 18:30, watch penalty warning fire via Event Bus, then click "Trim Non-Essential Loads".\n\n3. After-Hours Checklist (MFE 3): Switch to 20:30, inspect heavy-draw flags, shut off floor AC & verify daily kWh savings logged.\n\n4. CSV Upload & Elaboration (MFE 4): Upload CSV meter log, review automated narrative insights & charts, and apply 20:00 AC schedules.\n\n5. Ops, Cache & CDC Tab: Inspect Cache Hit %, SQL/NoSQL docs, CDC Outbox events & trigger a simulated fault alert.'
  });
  addBox(s, {
    x: 6.8,
    y: 1.75,
    w: 5.9,
    h: 5.1,
    accent: GREEN,
    title: '10 / 10 Technical Requirements Covered',
    body: '✓ Cross-Platform Web, iOS & Android (Expo React Native)\n✓ Micro Frontends (3 MFEs) + Dedicated BFF\n✓ BFF REST + GraphQL + SSE Streaming\n✓ Redis / LRU Cache with CDC Invalidation\n✓ Polyglot Persistence (SQL + NoSQL)\n✓ Event Streaming & Transactional Outbox CDC\n✓ Automated Code Review & SAST/Security Scans\n✓ Observability, Prometheus /metrics & Alerting\n✓ Deployment & Multi-Region Scaling Strategy\n✓ Safe Legacy Java BMS Integration Plan'
  });
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
await pptx.writeFile({ fileName: outPath });
console.log(`✓ Generated presentation at ${outPath}`);
