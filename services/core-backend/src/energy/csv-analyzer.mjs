import { randomUUID } from 'node:crypto';

export function analyzeEnergyCsv(
  csvText,
  { fileName = 'campus-meter.csv', penaltyThresholdKw = 420, tariffRatePerKwh = 0 } = {}
) {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    throw new Error('CSV data must be a non-empty string');
  }
  if (!Number.isFinite(penaltyThresholdKw) || penaltyThresholdKw <= 0) {
    throw new Error('penaltyThresholdKw must be a positive number');
  }
  if (!Number.isFinite(tariffRatePerKwh) || tariffRatePerKwh < 0) {
    throw new Error('tariffRatePerKwh must be a non-negative number');
  }

  const [headerRow, ...dataRows] = parseCsv(csvText);
  if (!headerRow) {
    throw new Error('CSV must include a header row');
  }

  const headers = headerRow.map((header) =>
    header
      .trim()
      .replace(/^\uFEFF/, '')
      .toLowerCase()
      .replace(/[ -]+/g, '_')
  );
  const headerIndexes = new Map();
  headers.forEach((header, index) => {
    if (!header) throw new Error('CSV headers must not be empty');
    if (headerIndexes.has(header)) throw new Error(`CSV contains duplicate "${header}" column`);
    headerIndexes.set(header, index);
  });
  for (const required of ['timestamp', 'total_load_kw']) {
    if (!headerIndexes.has(required)) throw new Error(`CSV is missing required "${required}" column`);
  }

  const parsedRows = dataRows
    .filter((cells) => cells.some((cell) => cell.trim() !== ''))
    .map((cells, index) => {
      if (cells.length !== headers.length) {
        throw new Error(`CSV row ${index + 2} has ${cells.length} columns; expected ${headers.length}`);
      }

      const read = (...columns) => {
        for (const column of columns) {
          const position = headerIndexes.get(column);
          if (position !== undefined) return cells[position].trim();
        }
        return '';
      };
      const timestamp = read('timestamp', 'time', 'datetime', 'date_time');
      const timestampMs = Date.parse(timestamp);
      if (!timestamp || !Number.isFinite(timestampMs)) {
        throw new Error(`CSV row ${index + 2} has an invalid timestamp`);
      }
      const hourMatch = timestamp.match(/(?:T|\s)(\d{2}):(\d{2})/);
      if (!hourMatch || Number(hourMatch[1]) > 23 || Number(hourMatch[2]) > 59) {
        throw new Error(`CSV row ${index + 2} timestamp must include a valid time`);
      }

      const readNumber = (...columns) => {
        const value = read(...columns);
        if (!value) return 0;
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < 0) {
          throw new Error(`CSV row ${index + 2} has an invalid ${columns[0]} value`);
        }
        return parsed;
      };
      const totalLoadValue = read('total_load_kw', 'totalloadkw', 'load_kw', 'demand_kw');
      const totalLoadKw = Number(totalLoadValue);
      if (!totalLoadValue || !Number.isFinite(totalLoadKw) || totalLoadKw < 0) {
        throw new Error(`CSV row ${index + 2} must have a non-negative total_load_kw value`);
      }
      const batteryValue = read('battery_kw', 'batterykw');
      const batteryKw = batteryValue ? Number(batteryValue) : 0;
      if (!Number.isFinite(batteryKw)) {
        throw new Error(`CSV row ${index + 2} has an invalid battery_kw value`);
      }

      const acStatus = read('ac_status', 'acstatus').toUpperCase();
      const hour = Number(hourMatch[1]);
      return {
        timestamp,
        timestampMs,
        hour,
        floorName: read('floor', 'floor_name', 'floorname') || 'Unknown floor',
        solarKw: readNumber('solar_kw', 'solarkw'),
        batteryKw,
        gridKw: readNumber('grid_kw', 'gridkw'),
        totalLoadKw,
        acStatus: acStatus || 'UNKNOWN',
        afterHoursWaste: (hour >= 20 || hour < 6) && acStatus === 'ON',
        penaltyBreach: totalLoadKw >= penaltyThresholdKw
      };
    });

  if (!parsedRows.length) throw new Error('CSV must contain at least one data row');

  const rows = parsedRows.sort((left, right) => left.timestampMs - right.timestampMs);
  const peakRow = rows.reduce((peak, row) => (row.totalLoadKw > peak.totalLoadKw ? row : peak));
  const totalKwhConsumed = integrateReadings(rows, (row) => row.totalLoadKw);
  const totalSolarKwh = integrateReadings(rows, (row) => row.solarKw);
  const estimatedWasteKwh = rows.reduce(
    (total, row) => total + (row.afterHoursWaste ? row.totalLoadKw : 0),
    0
  );
  const daysCovered = new Set(rows.map((row) => row.timestamp.slice(0, 10))).size;
  const avgSolarKw = average(rows, 'solarKw');
  const avgGridKw = average(rows, 'gridKw');
  const summary = {
    peakLoadKw: peakRow.totalLoadKw,
    peakTimestamp: peakRow.timestamp,
    avgSolarKw,
    avgGridKw,
    totalKwhConsumed,
    totalSolarKwh,
    solarOffsetPct: totalKwhConsumed > 0 ? round((totalSolarKwh / totalKwhConsumed) * 100, 1) : 0,
    penaltyBreachCount: rows.filter((row) => row.penaltyBreach).length,
    afterHoursWasteRows: rows.filter((row) => row.afterHoursWaste).length,
    estimatedWasteKwh,
    estimatedDailySavingsUsd: round((estimatedWasteKwh / daysCovered) * tariffRatePerKwh, 2),
    estimatedMonthlySavingsUsd: round((estimatedWasteKwh / daysCovered) * tariffRatePerKwh * 30, 2)
  };

  const narrativeParagraphs = [
    `The file contains ${rows.length} meter reading${rows.length === 1 ? '' : 's'}.`,
    `Peak demand reached ${summary.peakLoadKw} kW at ${summary.peakTimestamp}, against a ${penaltyThresholdKw} kW penalty threshold.`,
    summary.afterHoursWasteRows
      ? `${summary.afterHoursWasteRows} after-hours reading${summary.afterHoursWasteRows === 1 ? '' : 's'} found with air conditioning left ON.`
      : 'No after-hours readings with air conditioning left ON were found.'
  ];

  const recommendations = [];
  const afterHoursByFloor = new Map();
  for (const row of rows) {
    if (row.afterHoursWaste) {
      const current = afterHoursByFloor.get(row.floorName) || { count: 0, loadKw: 0 };
      current.count += 1;
      current.loadKw += row.totalLoadKw;
      afterHoursByFloor.set(row.floorName, current);
    }
  }
  for (const [floorName, values] of afterHoursByFloor) {
    recommendations.push({
      id: `rec-${recommendations.length + 1}`,
      floorName,
      action: 'Schedule non-essential air conditioning to switch off after 20:00.',
      expectedKwhSaved: round(values.loadKw / values.count, 1),
      rationale: `${values.count} after-hours reading${values.count === 1 ? '' : 's'} found with AC ON.`
    });
  }
  if (summary.penaltyBreachCount) {
    recommendations.push({
      id: `rec-${recommendations.length + 1}`,
      floorName: 'Building',
      action: 'Shift or shed non-essential loads during peak periods.',
      expectedKwhSaved: 0,
      rationale: `${summary.penaltyBreachCount} reading${summary.penaltyBreachCount === 1 ? '' : 's'} met or exceeded the demand threshold.`
    });
  }
  if (!recommendations.length) {
    recommendations.push({
      id: 'rec-1',
      floorName: 'Building',
      action: 'Continue monitoring peak demand and maintain after-hours schedules.',
      expectedKwhSaved: 0,
      rationale: 'No peak breaches or after-hours AC waste were found in this file.'
    });
  }

  const findings = rows.flatMap((row, index) => {
    const rowFindings = [];
    if (row.penaltyBreach) {
      rowFindings.push({
        id: `finding-peak-${index + 1}`,
        severity: 'CRITICAL',
        category: 'PEAK_BREACH',
        timestamp: row.timestamp,
        floorName: row.floorName,
        title: 'Demand threshold reached',
        detail: `${row.totalLoadKw} kW is at or above the ${penaltyThresholdKw} kW threshold.`,
        kwValue: row.totalLoadKw
      });
    }
    if (row.afterHoursWaste) {
      rowFindings.push({
        id: `finding-after-hours-${index + 1}`,
        severity: 'WARNING',
        category: 'AFTER_HOURS_WASTE',
        timestamp: row.timestamp,
        floorName: row.floorName,
        title: 'Air conditioning active after hours',
        detail: `${row.totalLoadKw} kW recorded with AC ON at ${row.hour}:00.`,
        kwValue: row.totalLoadKw
      });
    }
    return rowFindings;
  });
  const previewRows = parsedRows.slice(0, 20).map((row) => ({
    timestamp: row.timestamp,
    floor: row.floorName,
    solar_kw: row.solarKw,
    battery_kw: row.batteryKw,
    grid_kw: row.gridKw,
    total_load_kw: row.totalLoadKw,
    ac_status: row.acStatus
  }));

  return {
    id: `csv-${randomUUID()}`,
    fileName,
    analyzedAt: new Date().toISOString(),
    rowCount: rows.length,
    penaltyThresholdKw,
    summary,
    narrativeParagraphs,
    recommendations,
    findings,
    series: rows.map(({ timestamp, hour, floorName, solarKw, batteryKw, gridKw, totalLoadKw, acStatus }) => ({
      timestamp,
      hour,
      floorName,
      solarKw,
      batteryKw,
      gridKw,
      totalLoadKw,
      acStatus
    })),
    previewRows
  };
}

function average(rows, key) {
  return round(rows.reduce((sum, row) => sum + row[key], 0) / rows.length, 1);
}

function integrateReadings(rows, selectValue) {
  let total = 0;
  for (let index = 1; index < rows.length; index += 1) {
    const previous = rows[index - 1];
    const current = rows[index];
    const hours = (current.timestampMs - previous.timestampMs) / 3_600_000;
    if (hours > 0) total += ((selectValue(previous) + selectValue(current)) / 2) * hours;
  }
  return round(total, 1);
}

function round(value, digits) {
  return Number(value.toFixed(digits));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (char === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      cell += char;
    }
  }

  if (quoted) throw new Error('CSV contains an unterminated quoted field');
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
