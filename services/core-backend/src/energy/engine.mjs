import { randomUUID } from 'node:crypto';
import { TOPICS } from '../../../../packages/shared-types/src/index.mjs';

export class EnergyEngine {
  constructor({ sqlStore, nosqlStore, eventBus, observability }) {
    this.sqlStore = sqlStore;
    this.nosqlStore = nosqlStore;
    this.eventBus = eventBus;
    this.observability = observability;
    this.simulatedHour = 18; // Default 6:00 PM evening peak-tariff demo window
    this.batterySocPct = 76.0;
    this.spikeSurgeKw = 0;
    this.timer = null;
  }

  start(intervalMs = 2500) {
    if (this.timer) return;
    // Generate immediate initial samples so charts are populated on boot
    for (let i = 0; i < 8; i += 1) {
      this.tick({ publish: false });
    }
    this.timer = setInterval(() => {
      this.tick({ publish: true }).catch((err) => {
        this.observability.error('energy_engine.tick_failed', { error: err?.message || String(err) });
      });
    }, intervalMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setSimulatedHour(hour) {
    const parsed = Number(hour);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 23) {
      throw new Error('simulatedHour must be between 0 and 23');
    }
    this.simulatedHour = Math.floor(parsed);
    return this.tick({ publish: true });
  }

  triggerPeakSpikeDemo() {
    this.spikeSurgeKw = 190;
    return this.tick({ publish: true });
  }

  clearPeakSpikeDemo() {
    this.spikeSurgeKw = 0;
  }

  async trimNonEssentialLoads(buildingId = 'bldg-travancore') {
    const floors = this.sqlStore.getFloorsWithSchedules(buildingId);
    const targetMode = this.simulatedHour >= 20 ? 'OFF' : 'ECO';
    const trimmed = [];

    for (const f of floors) {
      if (!f.essential_only && f.ac_status === 'ON') {
        this.sqlStore.setFloorAcStatus(f.id, targetMode, 'Peak-Tariff Load Trim');
        trimmed.push(f.id);
      }
    }
    this.spikeSurgeKw = 0;
    const snapshot = await this.tick({ publish: true });
    this.observability.info('energy_engine.loads_trimmed', { buildingId, targetMode, trimmedFloors: trimmed });
    return snapshot;
  }

  _computeSolarKw(hour) {
    if (hour < 6 || hour > 18) return 0;
    const rad = ((hour - 6) / 12) * Math.PI;
    const base = Math.sin(rad) * 218;
    const cloudJitter = (Math.random() - 0.5) * 14;
    return Math.max(0, Number((base + cloudJitter).toFixed(1)));
  }

  async tick({ publish = true } = {}) {
    const buildingId = 'bldg-travancore';
    const building = this.sqlStore.getBuilding(buildingId);
    const tariff = this.sqlStore.getTariffForHour(buildingId, this.simulatedHour);
    const floors = this.sqlStore.getFloorsWithSchedules(buildingId);

    const isAfterHours = this.simulatedHour >= 20 || this.simulatedHour < 6;
    const isPeakWindow = this.simulatedHour >= 17 && this.simulatedHour < 22;

    const floorLoads = floors.map((f) => {
      const occupancyFactor = isAfterHours ? (f.essential_only ? 0.85 : 0.18) : 0.88;
      const acMultiplier = f.ac_status === 'ON' ? 1.0 : f.ac_status === 'ECO' ? 0.52 : 0.05;

      const baseHvac = f.floor_number === 6 ? 26 : f.essential_only ? 24 : 38;
      const surgeForFloor = f.floor_number === 2 || f.floor_number === 4 ? this.spikeSurgeKw * 0.45 : 0;

      const hvacKw = Number(((baseHvac * acMultiplier + surgeForFloor) * (0.94 + Math.random() * 0.12)).toFixed(1));
      const lightingKw = Number(((isAfterHours ? 4.2 : 11.5) * (0.9 + Math.random() * 0.15)).toFixed(1));
      const equipmentKw = Number(
        (((f.essential_only ? 22 : 14) * occupancyFactor + (f.floor_number === 5 ? this.spikeSurgeKw * 0.1 : 0)) *
          (0.92 + Math.random() * 0.16)).toFixed(1)
      );

      const kw = Number((hvacKw + lightingKw + equipmentKw).toFixed(1));
      this.sqlStore.updateFloorReading(f.id, kw);

      const heavyAfterHours =
        this.simulatedHour >= 20 &&
        !f.essential_only &&
        (kw > f.heavy_draw_threshold_kw || f.ac_status === 'ON');

      return {
        floorId: f.id,
        floorNumber: f.floor_number,
        floorName: f.name,
        kw,
        hvacKw,
        lightingKw,
        equipmentKw,
        acStatus: f.ac_status,
        essentialOnly: Boolean(f.essential_only),
        heavyAfterHours,
        heavyDrawThresholdKw: f.heavy_draw_threshold_kw,
        scheduledOffTime: f.scheduled_off_time || '20:00',
        scheduleEnabled: Boolean(f.schedule_enabled),
        estimatedDailyKwhSaving: f.estimated_daily_kwh_saving || 40
      };
    });

    const totalLoadKw = Number(floorLoads.reduce((sum, f) => sum + f.kw, 0).toFixed(1));
    const solarKw = this._computeSolarKw(this.simulatedHour);

    // Battery discharges during peak window or surge if SoC > 15%, charges during solar surplus
    let batteryKw = 0;
    if (solarKw > totalLoadKw * 0.45 && this.batterySocPct < 96) {
      batteryKw = -Number(Math.min(45, solarKw * 0.25).toFixed(1)); // negative = charging
      this.batterySocPct = Math.min(98, Number((this.batterySocPct + 0.3).toFixed(1)));
    } else if ((isPeakWindow || this.spikeSurgeKw > 0) && this.batterySocPct > 18) {
      batteryKw = Number(Math.min(68, totalLoadKw * 0.18).toFixed(1)); // positive = discharging
      this.batterySocPct = Math.max(15, Number((this.batterySocPct - 0.35).toFixed(1)));
    }

    const gridKw = Math.max(0, Number((totalLoadKw - solarKw - batteryKw).toFixed(1)));
    const penaltyThresholdKw = building.penalty_threshold_kw;
    const utilizationPct = Number(((totalLoadKw / penaltyThresholdKw) * 100).toFixed(1));
    const isPeakWarning = totalLoadKw >= penaltyThresholdKw * 0.88;

    const snapshot = {
      id: `tel-${randomUUID().slice(0, 10)}`,
      buildingId,
      buildingName: building.name,
      timestamp: new Date().toISOString(),
      solarKw,
      batteryKw,
      batterySocPct: this.batterySocPct,
      gridKw,
      totalLoadKw,
      penaltyThresholdKw,
      utilizationPct,
      tariffTier: tariff.tier_name,
      tariffRatePerKwh: isPeakWarning ? tariff.penalty_rate_per_kwh : tariff.rate_per_kwh,
      isPeakWarning,
      simulatedHour: this.simulatedHour,
      floorLoads
    };

    await this.nosqlStore.insert('telemetry_readings', snapshot);

    if (publish) {
      await this.eventBus.publish(TOPICS.TELEMETRY_LIVE, snapshot, {
        key: buildingId,
        source: 'iot-smart-meter-gateway'
      });

      if (isPeakWarning) {
        const severity = totalLoadKw >= penaltyThresholdKw ? 'CRITICAL' : 'WARNING';
        const incident = this.sqlStore.recordAlertIncident({
          buildingId,
          severity,
          category: 'PEAK_TARIFF',
          title:
            severity === 'CRITICAL'
              ? 'Utility Penalty Threshold Breached'
              : 'Approaching Peak-Tariff Penalty Threshold',
          message: `Building demand at ${totalLoadKw} kW (${utilizationPct}% of ${penaltyThresholdKw} kW cap). Grid draw ${gridKw} kW. Trim non-essential HVAC loads immediately.`,
          metricValue: totalLoadKw,
          thresholdValue: penaltyThresholdKw
        });

        await this.eventBus.publish(TOPICS.PEAK_TARIFF_ALERTS, incident, {
          key: buildingId,
          source: 'peak-tariff-detector'
        });
      }

      if (this.simulatedHour >= 20) {
        const heavyFloors = floorLoads.filter((f) => f.heavyAfterHours);
        if (heavyFloors.length > 0) {
          this.sqlStore.recordAlertIncident({
            buildingId,
            severity: 'WARNING',
            category: 'AFTER_HOURS_LOAD',
            title: `${heavyFloors.length} Floor(s) Drawing Heavy Power After 8:00 PM`,
            message: `${heavyFloors.map((f) => f.floorName.split('—')[0].trim()).join(', ')} still active after 20:00. Execute scheduled AC shutdown.`,
            metricValue: heavyFloors.reduce((s, f) => s + f.kw, 0),
            thresholdValue: 22
          });
        }
      }
    }

    return snapshot;
  }
}
