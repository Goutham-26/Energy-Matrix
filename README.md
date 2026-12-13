# Energy Matrix — Smart Campus & Commercial Energy Monitoring Platform

Built for the **Agentic AI & Skills Hackathon (TRV Techno Park Phase 1)**.

Energy Matrix helps commercial buildings and college campuses eliminate steep utility peak-tariff penalties and wasted evening HVAC energy by tracking live rooftop solar vs. battery vs. utility grid usage, issuing real-time peak-load spike warnings, and scheduling after-hours floor AC shutdowns across **Web, iOS, and Android** from a single codebase.

---

## Core Product Workflows
1. **Live Solar vs. Grid Usage Meter** (`@voltpulse/mfe-solar-meter`): Real-time kW drawn from rooftop solar, battery storage (SoC & charge/discharge), and utility grid, rendered in cross-platform SVG time-series charts and clean-mix bars.
2. **Peak-Tariff Spike Alert & Load Trimming** (`@voltpulse/mfe-peak-alerts`): Real-time SSE push warnings when demand approaches the 420 kW penalty cap (88% warning / 100% breach), with one-click non-essential HVAC load shedding and incident acknowledgment.
3. **After-Hours Floor Power Checklist & AC Scheduler** (`@voltpulse/mfe-floor-checklist`): Flags non-essential floors still drawing heavy power after 8:00 PM (20:00), provides per-floor `ON / ECO / OFF` AC controls and auto-off schedules, and logs daily kWh, USD, and CO₂ savings.
4. **Historical CSV Analysis**: Upload meter-data CSV files to review peak breaches, after-hours AC waste, recommendations, and a paged solar-vs-grid usage chart.

---

## Hackathon Technical Rubric Mapping (100 / 100 Points)

| # | Technical Area | Implementation in Energy Matrix | Key Files |
|---|---|---|---|
| 1 | **Cross-Platform Front End** | Expo + React Native + React Native Web single codebase (Web, iOS, Android) | `apps/voltpulse-app/App.tsx`, `apps/voltpulse-app/app.json` |
| 2 | **MFE & BFF Architecture** | 3 independent Micro-Frontend packages loaded by App Shell + dedicated BFF | `packages/mfe-solar-meter`, `packages/mfe-peak-alerts`, `packages/mfe-floor-checklist`, `services/bff` |
| 3 | **BFF API Protocol** | Unified BFF exposing REST (`/api/v1/*`), GraphQL (`/graphql`), and SSE (`/api/v1/stream`) | `services/bff/src/index.mjs`, `services/bff/src/graphql/executor.mjs` |
| 4 | **Caching Mechanism** | Redis-compatible TTL+LRU Cache with Event-Bus CDC invalidation & `X-Cache` headers | `services/bff/src/cache/cache-manager.mjs` |
| 5 | **Polyglot Persistence** | Relational SQL (PostgreSQL / Node SQLite WAL) + NoSQL Document Store (MongoDB / JSONL) | `services/core-backend/src/db/sql-store.mjs`, `nosql-store.mjs`, `infra/sql/001_init.sql` |
| 6 | **Event Streaming & CDC** | Partitioned Event Bus (KafkaJS/Redpanda compatible) + Transactional Outbox CDC Poller | `services/event-bus/src/index.mjs` |
| 7 | **Code Review & Security Scans** | GitHub Actions CI + CodeQL + Semgrep + Gitleaks + Trivy + local SAST/lint scripts | `.github/workflows/*.yml`, `scripts/run-lint.mjs`, `scripts/run-security-audit.mjs` |
| 8 | **Observability & Alerting** | Structured JSON logs, Prometheus `/metrics`, p95 latency tracking, automated health alerts | `services/core-backend/src/observability/telemetry.mjs`, `infra/observability/` |
| 9 | **Deployment & Scaling Strategy** | K8s HPA auto-scaling, peak-hour pods, Redis/Kafka partitioning, Multi-Region Active-Active | `docs/ARCHITECTURE.md`, `infra/k8s/hpa-scaling.yaml`, `docs/VoltPulse_Hackathon_Presentation.pptx` |
| 10 | **Legacy System Integration** | Anti-Corruption Layer (ACL), mTLS Edge Gateway, Circuit Breaker & Async Queue for Java BMS | `docs/ARCHITECTURE.md`, `docs/VoltPulse_Hackathon_Presentation.pptx` |

---

## Quick Start (Local Development)

```bash
# 1. Run backend unit & integration tests (Event Bus, Polyglot DB + CDC, BFF REST/GraphQL/Cache)
npm test

# 2. Run static code quality & security SAST audit
npm run lint
npm run security:scan

# 3. Start full stack (BFF on :4000 + Expo Web MFE Shell on :8081)
npm run dev
```

### Optional Production Infrastructure (Docker)
```bash
docker compose up -d
```
Starts PostgreSQL 16, MongoDB 7, Redis 7, Redpanda (Kafka), Prometheus, and Grafana.
