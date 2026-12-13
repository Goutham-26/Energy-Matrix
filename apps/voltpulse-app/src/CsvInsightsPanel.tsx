import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import type { CsvElaborationReport } from '@voltpulse/shared-types';
import { analyzeCsvUpload, fetchLatestCsvReport } from './bffClient';

const CHART_PAGE_SIZE = 24;

export function CsvInsightsPanel() {
  const [report, setReport] = useState<CsvElaborationReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingPrevious, setLoadingPrevious] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chartOffset, setChartOffset] = useState(0);

  useEffect(() => {
    if (report) setChartOffset(Math.max(0, report.series.length - CHART_PAGE_SIZE));
  }, [report]);

  useEffect(() => {
    let active = true;
    fetchLatestCsvReport()
      .then((latest) => {
        if (active) setReport(latest);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Could not load the previous CSV report.');
        }
      })
      .finally(() => {
        if (active) setLoadingPrevious(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handlePickCsv = async () => {
    setErrorMessage(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
        multiple: false
      });
      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset || !asset.name.toLowerCase().endsWith('.csv')) {
        setErrorMessage('Choose a .csv file to analyze.');
        return;
      }

      setBusy(true);
      const csvText = asset.file ? await asset.file.text() : await new ExpoFile(asset.uri).text();
      const nextReport = await analyzeCsvUpload(asset.name, csvText);
      setReport(nextReport);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not analyze this CSV file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.panel}>
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text style={styles.title}>Historical Energy Analysis</Text>
          <Text style={styles.subtitle}>
            Upload a meter-data CSV to find peak demand breaches, solar contribution, and after-hours AC waste.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={handlePickCsv}
          style={[styles.uploadButton, busy && styles.disabledButton]}
        >
          {busy ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.uploadText}>Choose CSV</Text>}
        </Pressable>
      </View>

      <Text style={styles.formatHint}>
        Required columns: timestamp and total_load_kw. Optional: floor, solar_kw, battery_kw, grid_kw, ac_status.
      </Text>

      {errorMessage && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      {loadingPrevious && !report ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#38bdf8" />
          <Text style={styles.mutedText}>Loading the latest saved analysis...</Text>
        </View>
      ) : report ? (
        <View style={styles.report}>
          <View style={styles.reportHeader}>
            <Text style={styles.reportTitle} numberOfLines={1}>{report.fileName}</Text>
            <Text style={styles.reportMeta}>
              {report.rowCount} readings · analyzed {new Date(report.analyzedAt).toLocaleString()}
            </Text>
          </View>

          <View style={styles.metrics}>
            <Metric label="Peak load" value={`${report.summary.peakLoadKw} kW`} detail={report.summary.peakTimestamp} />
            <Metric label="Threshold breaches" value={String(report.summary.penaltyBreachCount)} detail={`${report.penaltyThresholdKw} kW cap`} />
            <Metric label="After-hours AC" value={String(report.summary.afterHoursWasteRows)} detail="readings with AC ON" />
            <Metric label="Solar offset" value={`${report.summary.solarOffsetPct.toFixed(1)}%`} detail={`${report.summary.totalSolarKwh} kWh estimated`} />
            <Metric
              label="Waste estimate"
              value={`${report.summary.estimatedWasteKwh} kWh`}
              detail={
                report.summary.estimatedMonthlySavingsUsd > 0
                  ? `$${report.summary.estimatedMonthlySavingsUsd}/month potential`
                  : 'Based on observed readings'
              }
            />
          </View>

          <HistoricalEnergyChart
            series={report.series}
            offset={chartOffset}
            onOffsetChange={setChartOffset}
          />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Analysis</Text>
            {report.narrativeParagraphs.map((paragraph, index) => (
              <Text key={`narrative-${index}`} style={styles.bodyText}>{paragraph}</Text>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recommendations</Text>
            {report.recommendations.map((recommendation) => (
              <View key={recommendation.id} style={styles.listCard}>
                <Text style={styles.listTitle}>{recommendation.floorName} · {recommendation.action}</Text>
                <Text style={styles.bodyText}>{recommendation.rationale}</Text>
                {recommendation.expectedKwhSaved > 0 && (
                  <Text style={styles.estimateText}>Estimated savings: {recommendation.expectedKwhSaved} kWh per reading</Text>
                )}
              </View>
            ))}
          </View>

          {report.findings.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Flags ({report.findings.length})</Text>
              {report.findings.slice(0, 10).map((finding) => (
                <View key={finding.id} style={styles.findingRow}>
                  <Text style={[styles.severity, finding.severity === 'CRITICAL' && styles.critical]}>
                    {finding.severity}
                  </Text>
                  <View style={styles.findingCopy}>
                    <Text style={styles.listTitle}>{finding.title} · {finding.floorName}</Text>
                    <Text style={styles.bodyText}>{finding.timestamp} — {finding.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {report.previewRows.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Readings preview</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  <View style={[styles.tableRow, styles.tableHeader]}>
                    <TableCell value="Timestamp" header />
                    <TableCell value="Floor" header />
                    <TableCell value="Solar kW" header />
                    <TableCell value="Grid kW" header />
                    <TableCell value="Load kW" header />
                    <TableCell value="AC" header />
                  </View>
                  {report.previewRows.slice(0, 10).map((row, index) => (
                    <View key={`preview-${index}`} style={styles.tableRow}>
                      <TableCell value={String(row.timestamp ?? '')} />
                      <TableCell value={String(row.floor ?? '')} />
                      <TableCell value={String(row.solar_kw ?? '')} />
                      <TableCell value={String(row.grid_kw ?? '')} />
                      <TableCell value={String(row.total_load_kw ?? '')} />
                      <TableCell value={String(row.ac_status ?? '')} />
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>No CSV analysis yet</Text>
          <Text style={styles.mutedText}>Select a historical meter-data CSV to create your first report.</Text>
        </View>
      )}
    </View>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail} numberOfLines={1}>{detail}</Text>
    </View>
  );
}

function TableCell({ value, header = false }: { value: string; header?: boolean }) {
  return <Text style={[styles.tableCell, header && styles.tableCellHeader]}>{value}</Text>;
}

function HistoricalEnergyChart({
  series,
  offset,
  onOffsetChange
}: {
  series: CsvElaborationReport['series'];
  offset: number;
  onOffsetChange: (offset: number) => void;
}) {
  const visibleSeries = series.slice(offset, offset + CHART_PAGE_SIZE);
  const chartWidth = 620;
  const chartHeight = 220;
  const padLeft = 46;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 34;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;
  const maxValue = Math.max(1, ...visibleSeries.flatMap((point) => [point.solarKw, point.gridKw]));
  const maxY = Math.ceil(maxValue / 50) * 50 || 1;
  const toX = (index: number) =>
    visibleSeries.length <= 1
      ? padLeft + innerWidth / 2
      : padLeft + (index / (visibleSeries.length - 1)) * innerWidth;
  const toY = (value: number) => padTop + innerHeight - (value / maxY) * innerHeight;
  const buildPath = (key: 'solarKw' | 'gridKw') =>
    visibleSeries
      .map((point, index) => `${index === 0 ? 'M' : 'L'} ${toX(index).toFixed(1)} ${toY(point[key]).toFixed(1)}`)
      .join(' ');
  const labelIndexes = [...new Set([0, Math.round((visibleSeries.length - 1) / 3), Math.round(((visibleSeries.length - 1) * 2) / 3), visibleSeries.length - 1])]
    .filter((index) => index >= 0);
  const lastOffset = Math.max(0, series.length - CHART_PAGE_SIZE);
  const visibleEnd = Math.min(series.length, offset + visibleSeries.length);

  return (
    <View style={styles.chartSection}>
      <View style={styles.chartHeading}>
        <View>
          <Text style={styles.sectionTitle}>Historical Solar vs. Grid Usage</Text>
          <Text style={styles.chartSubtitle}>Power readings across the selected part of the CSV.</Text>
        </View>
        <View style={styles.chartPager}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scroll to earlier readings"
            accessibilityState={{ disabled: offset <= 0 }}
            disabled={offset <= 0}
            onPress={() => onOffsetChange(Math.max(0, offset - CHART_PAGE_SIZE))}
            style={[styles.pageButton, offset <= 0 && styles.pageButtonDisabled]}
          >
            <Text style={styles.pageButtonText}>‹ Previous</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Scroll to later readings"
            accessibilityState={{ disabled: offset >= lastOffset }}
            disabled={offset >= lastOffset}
            onPress={() => onOffsetChange(Math.min(lastOffset, offset + CHART_PAGE_SIZE))}
            style={[styles.pageButton, offset >= lastOffset && styles.pageButtonDisabled]}
          >
            <Text style={styles.pageButtonText}>Next ›</Text>
          </Pressable>
        </View>
      </View>

      {visibleSeries.length ? (
        <>
          <View style={styles.chartFrame}>
            <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
              <Rect
                x={padLeft}
                y={padTop}
                width={innerWidth}
                height={innerHeight}
                fill="#0b1220"
                rx={6}
              />
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + innerHeight * (1 - ratio);
                return (
                  <React.Fragment key={ratio}>
                    <Line x1={padLeft} y1={y} x2={padLeft + innerWidth} y2={y} stroke="#1e293b" strokeWidth={1} />
                    <SvgText x={4} y={y + 4} fill="#64748b" fontSize={10}>
                      {Math.round(maxY * ratio)}
                    </SvgText>
                  </React.Fragment>
                );
              })}
              <Path d={buildPath('solarKw')} fill="none" stroke="#fbbf24" strokeWidth={2.5} />
              <Path d={buildPath('gridKw')} fill="none" stroke="#818cf8" strokeWidth={2.5} />
              {visibleSeries.map((point, index) => (
                <React.Fragment key={`${point.timestamp}-${index}`}>
                  <Circle cx={toX(index)} cy={toY(point.solarKw)} r={2.5} fill="#fbbf24" />
                  <Circle cx={toX(index)} cy={toY(point.gridKw)} r={2.5} fill="#818cf8" />
                </React.Fragment>
              ))}
              {labelIndexes.map((index) => (
                <SvgText
                  key={`time-${index}`}
                  x={toX(index)}
                  y={chartHeight - 8}
                  fill="#64748b"
                  fontSize={9}
                  textAnchor={index === 0 ? 'start' : index === visibleSeries.length - 1 ? 'end' : 'middle'}
                >
                  {formatChartTime(visibleSeries[index].timestamp)}
                </SvgText>
              ))}
            </Svg>
          </View>
          <View style={styles.chartFooter}>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#fbbf24' }]} />
                <Text style={styles.mutedText}>Solar kW</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#818cf8' }]} />
                <Text style={styles.mutedText}>Grid kW</Text>
              </View>
            </View>
            <Text style={styles.chartRange}>
              Readings {offset + 1}–{visibleEnd} of {series.length}
            </Text>
          </View>
        </>
      ) : (
        <Text style={styles.mutedText}>No solar/grid readings are available in this report.</Text>
      )}
    </View>
  );
}

function formatChartTime(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? timestamp.slice(0, 16)
    : date.toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 18,
    gap: 16
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12
  },
  headingCopy: {
    flex: 1,
    minWidth: 240,
    gap: 5
  },
  title: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: '800'
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 13,
    lineHeight: 19
  },
  uploadButton: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 42,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  disabledButton: {
    opacity: 0.65
  },
  uploadText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800'
  },
  formatHint: {
    color: '#64748b',
    fontSize: 11,
    lineHeight: 17
  },
  errorBox: {
    backgroundColor: '#450a0a',
    borderColor: '#ef4444',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12
  },
  errorText: {
    color: '#fecaca',
    fontSize: 12
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24
  },
  mutedText: {
    color: '#94a3b8',
    fontSize: 12
  },
  report: {
    gap: 18
  },
  reportHeader: {
    gap: 4
  },
  reportTitle: {
    color: '#e2e8f0',
    fontSize: 16,
    fontWeight: '700'
  },
  reportMeta: {
    color: '#64748b',
    fontSize: 11
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  metricCard: {
    backgroundColor: '#111c31',
    borderColor: '#26354c',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexGrow: 1,
    flexBasis: 150,
    gap: 5
  },
  metricLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700'
  },
  metricValue: {
    color: '#f8fafc',
    fontSize: 19,
    fontWeight: '800'
  },
  metricDetail: {
    color: '#64748b',
    fontSize: 10
  },
  section: {
    gap: 9
  },
  sectionTitle: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '800'
  },
  chartSection: {
    backgroundColor: '#111c31',
    borderColor: '#26354c',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10
  },
  chartHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10
  },
  chartSubtitle: {
    color: '#64748b',
    fontSize: 10,
    marginTop: 3
  },
  chartPager: {
    flexDirection: 'row',
    gap: 6
  },
  pageButton: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  pageButtonDisabled: {
    opacity: 0.4
  },
  pageButtonText: {
    color: '#cbd5e1',
    fontSize: 10,
    fontWeight: '700'
  },
  chartFrame: {
    backgroundColor: '#0b1220',
    borderRadius: 8,
    overflow: 'hidden'
  },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  chartRange: {
    color: '#64748b',
    fontSize: 10
  },
  bodyText: {
    color: '#94a3b8',
    fontSize: 12,
    lineHeight: 18
  },
  listCard: {
    backgroundColor: '#111c31',
    borderColor: '#26354c',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 5
  },
  listTitle: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '700'
  },
  estimateText: {
    color: '#34d399',
    fontSize: 11,
    fontWeight: '700'
  },
  findingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#111c31',
    borderRadius: 10,
    padding: 11
  },
  severity: {
    color: '#fbbf24',
    fontSize: 9,
    fontWeight: '900',
    paddingTop: 2
  },
  critical: {
    color: '#f87171'
  },
  findingCopy: {
    flex: 1,
    gap: 3
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b'
  },
  tableHeader: {
    backgroundColor: '#111c31'
  },
  tableCell: {
    color: '#cbd5e1',
    fontSize: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    minWidth: 74,
    maxWidth: 180
  },
  tableCellHeader: {
    color: '#38bdf8',
    fontWeight: '800'
  },
  emptyState: {
    borderColor: '#26354c',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    alignItems: 'center',
    padding: 28,
    gap: 7
  },
  emptyTitle: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '700'
  }
});
