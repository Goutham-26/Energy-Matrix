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

