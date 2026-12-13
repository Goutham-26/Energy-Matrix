# VoltPulse Hackathon Demonstration & Presentation Script

> **Hackathon Requirement Reminder:** Record your screen with your voice, starting with a clear slide-by-slide walkthrough of `docs/VoltPulse_Hackathon_Presentation.pptx`, followed immediately by a live application demo explaining both what is happening on screen and what is happening behind the scenes across the architecture.

---

## Part 1: PowerPoint Walkthrough (~3–4 minutes)
1. **Slide 1 (Title)**: Introduce **VoltPulse** — One-person startup solution for commercial & campus peak-tariff penalty prevention.
2. **Slide 2 (Problem & Product Workflows)**: Explain steep peak-tariff penalties, wasted evening AC on empty floors, and the 3 workflows (Live Solar vs. Grid Meter, Peak-Tariff Spike Alert, After-Hours Floor Power Checklist).
3. **Slide 3 (Cross-Platform & MFE+BFF Architecture)**: Highlight Expo React Native + React Native Web single codebase (Web, iOS, Android) structured as 3 isolated MFEs (`mfe-solar-meter`, `mfe-peak-alerts`, `mfe-floor-checklist`) communicating with a dedicated BFF (REST + GraphQL + SSE).
4. **Slide 4 (Caching & Polyglot Persistence)**: Explain Redis/LRU TTL caching (`X-Cache` + CDC invalidation) and dual storage: Relational SQL (PostgreSQL/SQLite for floors, AC schedules, daily kWh savings, outbox) + NoSQL Document Store (time-series telemetry & CDC audit stream).
5. **Slide 5 (Event Streaming & CDC)**: Walk through the Kafka-compatible Event Bus + Transactional Outbox CDC Poller triggering real-time push alerts and cache invalidations.
6. **Slide 6 (DevSecOps & Observability)**: Show automated CI code quality/lint, Semgrep/CodeQL/Gitleaks/Trivy security workflows, Prometheus `/metrics`, structured JSON logs, and automated anomaly alerts.
7. **Slide 7 (Deployment & Scaling Strategy)**: Present K8s HPA/KEDA auto-scaling, Kafka partitioning for peak hours, Redis read absorption, and Multi-Region Active-Active HA.
8. **Slide 8 (Legacy Java BMS Integration)**: Explain the mTLS Edge Gateway, Anti-Corruption Layer (ACL), Circuit Breaker, and Async Command Queue protecting fragile on-premise Java APIs.

---

## Part 2: Live Application Demo (~3 minutes)
Start the app beforehand with `npm run dev` (BFF at `:4000`, Expo Web at `:8081`).

1. **App Shell & Live Solar vs. Grid Meter (MFE 1)**:
   - Point to the top bar: **LIVE SSE** badge, **BFF CACHE: HIT/MISS** latency indicator, and **3 MFEs Loaded**.
   - Click **14:00 Solar Peak** (runs a **GraphQL mutation** `setSimulatedHour`): show rooftop solar jumping, battery charging from surplus, and clean energy mix rising.
   - Behind the scenes: Core simulator writes telemetry to **NoSQL**, publishes to `energy.telemetry.live` on the **Event Bus**, and **BFF SSE** pushes updates to the UI.

2. **Peak-Tariff Spike Alert & Load Trimming (MFE 2)**:
   - Click **18:30 Peak Tariff**, then click **⚡ Simulate Spike**.
   - Show the **Penalty Threshold Gauge** turning red (>88% / 420 kW cap) and an instant **Peak-Tariff Warning** appearing in the incident feed.
   - Click **Trim Non-Essential Loads**: watch non-essential floor AC switch to `ECO`, grid load drop safely below cap, and a new entry appear in **Daily kWh Savings**.
   - Behind the scenes: SQL transaction updates `floors` + `daily_kwh_savings` + `outbox_events` -> **CDC Poller** publishes `cdc.sql.floors` -> **Cache invalidates** -> UI refreshes immediately.

3. **After-Hours Floor Power Checklist (MFE 3)**:
   - Click **20:30 After-Hours**.
   - Point out floors flagged with **HEAVY DRAW AFTER 8 PM** (while Floor 3 Server Wing stays marked **ESSENTIAL SERVER WING**).
   - Toggle a flagged floor to **AC OFF** and change its **Auto-Off** schedule to `20:00`.
   - Show the warning badge clear and **Saved Today (kWh & USD)** increase.

4. **Ops, Cache & CDC Tab (Observability & Alerting)**:
   - Open the **Ops, Cache & CDC** tab.
   - Point out live **Cache Hit Ratio %**, **SQL + NoSQL document counts**, **CDC Outbox Events** streamed from your floor AC clicks, and **BFF p95 latency**.
   - Click **⚠ Simulate Component Fault** -> show the **CRITICAL Automated Observability Alert** appear immediately, then click **✓ Recover NoSQL Node**.
   - Wrap up by showing `npm test` and `npm run security:scan` passing in the terminal!
