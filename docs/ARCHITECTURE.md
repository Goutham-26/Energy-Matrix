# VoltPulse Solution Architecture & Design Specification

## 1. End-to-End Architecture Overview

```mermaid
flowchart LR
  subgraph Client["Cross-Platform App Shell (Expo React Native: Web / iOS / Android)"]
    MFE1["MFE 1: Solar vs. Grid Meter"]
    MFE2["MFE 2: Peak-Tariff Alerts"]
    MFE3["MFE 3: After-Hours Checklist"]
  end

  subgraph BFF["Dedicated BFF Layer (Port 4000)"]
    REST["REST API (/api/v1/*)"]
    GQL["GraphQL (/graphql)"]
    SSE["SSE Push Stream (/api/v1/stream)"]
    CACHE["Redis / LRU Cache"]
  end

  subgraph Core["Core Backend & Event Streaming"]
    SQL["Relational SQL (PostgreSQL / SQLite)"]
    NOSQL["NoSQL Document Store (MongoDB / JSONL)"]
    CDC["CDC Outbox Poller"]
    BUS["Kafka / Event Stream Broker"]
  end

  MFE1 --> REST
  MFE2 --> SSE
  MFE3 --> GQL
  REST --> CACHE
  GQL --> CACHE
  CACHE --> SQL
  CACHE --> NOSQL
  SQL -->|Transactional Outbox| CDC
  CDC --> BUS
  BUS -->|Cache Invalidate| CACHE
  BUS -->|Live Telemetry & Alerts| SSE
```

## 2. Deployment & Scaling Strategy (Theoretical)
- **Container & Orchestration**: Stateless BFF and Core Ingestion services packaged as multi-stage Alpine containers deployed on Kubernetes (EKS/GKE) across 3 Availability Zones.
- **Peak-Hour Auto-Scaling**:
  - `HorizontalPodAutoscaler` (`infra/k8s/hpa-scaling.yaml`) scales BFF pods from `3` to `40` replicas based on CPU (`65%`) and active SSE/WebSocket connections (`1,500/pod`).
  - **KEDA Event-Driven Scaling** scales telemetry workers based on Kafka consumer lag during commercial peak windows (09:00–18:00 and 19:55–20:15 scheduled AC shutdown bursts).
- **Max-Load Handling (100,000+ Smart Meters)**:
  - Telemetry ingestion partitioned by `buildingId` across 24 Kafka partitions.
  - Redis Cluster read-through caching absorbs >90% of dashboard reads at sub-2ms latency, protecting PostgreSQL primary nodes.
  - Timescale/NoSQL TTL & hot/warm tiering keeps active operational queries fast.
- **Multi-Region High Availability**:
  - **Active-Active** edge routing via Global Load Balancer (Cloudflare/Route53 latency-based routing) across `ap-south-1` (Mumbai) and `ap-southeast-1` (Singapore).
  - Asynchronous cross-region replication for PostgreSQL read replicas, MongoDB Atlas global clusters, and Kafka MirrorMaker 2.

## 3. Legacy System Integration Plan (Theoretical)
Many commercial campuses operate an **on-premise Legacy Building Management System (BMS)** built on traditional **Java EE / SOAP / synchronous REST APIs** without cloud elasticity, modern auth, or AI forecasting.

```mermaid
flowchart LR
  Cloud["VoltPulse Cloud (Kafka + BFF)"] <-->|mTLS + WireGuard VPN| Edge["On-Prem Edge Gateway & ACL"]
  Edge -->|Circuit Breaker & Rate Limiter| Legacy["Legacy Java BMS (SOAP/REST/BACnet)"]
```

- **Strangler Fig & Anti-Corruption Layer (ACL)**: A lightweight Edge Gateway translates modern JSON/Protobuf cloud commands (`SET_FLOOR_AC_MODE`) into legacy Java XML/SOAP or BACnet payloads without modifying legacy code.
- **Circuit Breaker & Backpressure Queue**: Legacy Java thread pools collapse under burst traffic. The Edge Gateway consumes commands from a persistent queue and enforces strict rate limiting (e.g., max 5 req/sec) with a Resilience4j-style circuit breaker and automatic retry/DLQ.
- **Zero-Trust Security**: Outbound-only mTLS WireGuard tunnel from the campus network to the cloud broker—no inbound firewall ports opened into the campus LAN.
- **AI Enrichment in Cloud**: Historical telemetry streamed out from the legacy BMS feeds cloud peak-prediction models without burdening on-premise Java servers.
