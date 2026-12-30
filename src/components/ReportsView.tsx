import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarBlank,
  Check,
  DownloadSimple,
  FileText,
  Printer,
  Sparkle,
} from '@phosphor-icons/react';
import {
  CurrencyCode,
  ElectricityEntry,
  Granularity,
  ReportFilterMode,
} from '../types/energy';
import {
  aggregateEntries,
  buildCsvReport,
  computeOverviewMetrics,
  filterEntriesByReportRange,
  formatHumanDate,
  formatKwh,
  formatMoney,
  getAvailableMonths,
  getTodayIsoDate,
  round2,
} from '../utils/electricity';
import {
  UsageCalculationResult,
  buildBalanceRunwayForecast,
  calculateReadingUsage,
} from '../utils/usageAnalytics';
import { ChartAccents, resolveChartColors } from '../utils/chartTheme';
import { triggerFileDownload } from '../services/storage';
import { AnimatedNumber } from './AnimatedNumber';
import { BezelCard, PrimaryPillButton } from './BezelCard';
import { UsageOverTimeChart } from './ChartsPanel';

interface ReportsViewProps {
  entries: ElectricityEntry[];
  currency: CurrencyCode;
  onStatusMessage: (msg: string) => void;
  chartAccents?: ChartAccents;
}

export function ReportsView({
  entries,
  currency,
  onStatusMessage,
  chartAccents,
}: ReportsViewProps) {
  const colors = useMemo(() => resolveChartColors(chartAccents), [chartAccents]);
  const availableMonths = useMemo(() => getAvailableMonths(entries), [entries]);

  const [filterMode, setFilterMode] = useState<ReportFilterMode>('all');
  const [selectedMonths, setSelectedMonths] = useState<string[]>(() =>
    availableMonths.slice(0, 1).map((m) => m.key)
  );
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [granularity, setGranularity] = useState<Granularity>('daily');

  // Keep selectedMonths seeded if entries arrive after initial mount
  useEffect(() => {
    if (availableMonths.length > 0 && selectedMonths.length === 0) {
      setSelectedMonths([availableMonths[0].key]);
    }
  }, [availableMonths, selectedMonths.length]);

  const filteredEntries = useMemo(
    () =>
      filterEntriesByReportRange(entries, {
        mode: filterMode,
        selectedMonths,
        startDate,
        endDate,
      }),
    [entries, filterMode, selectedMonths, startDate, endDate]
  );

  // Calculate reading-to-reading usage on full timeline first so cross-boundary readings keep accuracy,
  // then slice daily usage buckets to the active report filter.
  const fullUsage = useMemo(() => calculateReadingUsage(entries), [entries]);

  const filteredUsage: UsageCalculationResult = useMemo(() => {
    const matchesDate = (isoDate: string): boolean => {
      if (filterMode === 'all') return true;
      if (filterMode === 'months') {
        if (selectedMonths.length === 0) return false;
        return selectedMonths.includes(isoDate.slice(0, 7));
      }
      if (startDate && isoDate < startDate) return false;
      if (endDate && isoDate > endDate) return false;
      return true;
    };

    const dailyUsage = fullUsage.dailyUsage.filter((d) => matchesDate(d.date));
    const totalMeasuredUsedKwh = round2(
      dailyUsage.reduce((sum, d) => sum + d.usedKwh, 0)
    );
    const totalEstimatedValueRand = fullUsage.hasPricing
      ? round2(dailyUsage.reduce((sum, d) => sum + (d.estimatedValueRand ?? 0), 0))
      : null;

    return {
      ...fullUsage,
      dailyUsage,
      totalMeasuredUsedKwh,
      totalEstimatedValueRand,
      missingPurchaseIntervals: fullUsage.missingPurchaseIntervals.filter(
        (i) => matchesDate(i.endDate) || matchesDate(i.startDate)
      ),
    };
  }, [fullUsage, filterMode, selectedMonths, startDate, endDate]);

  const forecast = useMemo(
    () => buildBalanceRunwayForecast(entries, fullUsage, getTodayIsoDate()),
    [entries, fullUsage]
  );

  const reportSummaries = useMemo(
    () => aggregateEntries(filteredEntries, granularity),
    [filteredEntries, granularity]
  );

  const reportMetrics = useMemo(
    () => computeOverviewMetrics(filteredEntries),
    [filteredEntries]
  );

  const avgDailyMeasuredKwh = useMemo(() => {
    if (filteredUsage.dailyUsage.length === 0) return 0;
    return round2(
      filteredUsage.totalMeasuredUsedKwh / filteredUsage.dailyUsage.length
    );
  }, [filteredUsage]);

  const avgDailyMeasuredRand = useMemo(() => {
    if (
      filteredUsage.dailyUsage.length === 0 ||
      filteredUsage.totalEstimatedValueRand === null
    ) {
      return null;
    }
    return round2(
      filteredUsage.totalEstimatedValueRand / filteredUsage.dailyUsage.length
    );
  }, [filteredUsage]);

  const peakUsageDay = useMemo(() => {
    if (filteredUsage.dailyUsage.length === 0) return null;
    return filteredUsage.dailyUsage.reduce((best, cur) =>
      cur.usedKwh > best.usedKwh ? cur : best
    );
  }, [filteredUsage.dailyUsage]);

  const rangeLabel = useMemo(() => {
    if (filterMode === 'all') return 'All Logged Dates';
    if (filterMode === 'months') {
      if (selectedMonths.length === 0) return 'No months selected';
      const labels = availableMonths
        .filter((m) => selectedMonths.includes(m.key))
        .map((m) => m.label);
      return labels.join(', ');
    }
    if (startDate && endDate) {
      return `${formatHumanDate(startDate)} – ${formatHumanDate(endDate)}`;
    }
    if (startDate) return `From ${formatHumanDate(startDate)}`;
    if (endDate) return `Up to ${formatHumanDate(endDate)}`;
    return 'Custom Date Range';
  }, [filterMode, selectedMonths, availableMonths, startDate, endDate]);

  const toggleMonth = (monthKey: string) => {
    setSelectedMonths((prev) =>
      prev.includes(monthKey) ? prev.filter((k) => k !== monthKey) : [...prev, monthKey]
    );
  };

  const handleExportFilteredCsv = () => {
    if (filteredEntries.length === 0) return;
    const csv = buildCsvReport(filteredEntries, reportSummaries, granularity, currency);
    const suffix =
      filterMode === 'months' && selectedMonths.length > 0
        ? selectedMonths.join('_')
        : filterMode === 'custom' && (startDate || endDate)
          ? `${startDate || 'start'}-to-${endDate || 'end'}`
          : getTodayIsoDate();
    triggerFileDownload(
      csv,
      `electricity-report-${granularity}-${suffix}.csv`,
      'text/csv;charset=utf-8'
    );
    onStatusMessage(`Exported CSV report for ${rangeLabel}.`);
  };

  return (
    <div className="space-y-5 animate-soft-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111315]">
            Usage Reports
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#5B616A]">
            Pick any months or custom dates to generate a visual summary and export to CSV or PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrimaryPillButton
            onClick={handleExportFilteredCsv}
            disabled={filteredEntries.length === 0}
            icon={<DownloadSimple size={15} weight="light" />}
          >
            Export CSV
          </PrimaryPillButton>
          <PrimaryPillButton
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
            disabled={filteredEntries.length === 0}
            icon={<Printer size={14} weight="light" />}
          >
            Print / PDF
          </PrimaryPillButton>
        </div>
      </div>

      {/* Filter & Date Range Controls */}
      <BezelCard className="no-print" innerClassName="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarBlank
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-[#059669] shrink-0"
            />
            <span className="font-display text-sm font-bold text-[#111315]">
              Choose What to Include
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Range Mode */}
            <div
              role="group"
              aria-label="Report date filter mode"
              className="inline-flex flex-wrap max-w-full p-1 rounded-xl bg-black/[0.04]"
            >
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'months', label: 'Select Months' },
                  { id: 'custom', label: 'Custom Dates' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterMode(opt.id)}
                  aria-pressed={filterMode === opt.id}
                  className={`min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                    filterMode === opt.id
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#5B616A] hover:text-[#111315]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Summary Grouping */}
            <div
              role="group"
              aria-label="Report summary grouping"
              className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04]"
            >
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGranularity(opt.id)}
                  aria-pressed={granularity === opt.id}
                  className={`min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                    granularity === opt.id
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#5B616A] hover:text-[#111315]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Multi-Month Selector */}
        {filterMode === 'months' && (
          <div className="pt-3 border-t border-black/[0.06] space-y-2.5 animate-soft-reveal">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5B616A]">
              <span>Click one or more months to include in your report:</span>
              {availableMonths.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMonths(
                      selectedMonths.length === availableMonths.length
                        ? [availableMonths[0].key]
                        : availableMonths.map((m) => m.key)
                    )
                  }
                  className="font-medium text-[#047857] hover:underline cursor-pointer"
                >
                  {selectedMonths.length === availableMonths.length
                    ? 'Select Latest'
                    : 'Select All'}
                </button>
              )}
            </div>
            {availableMonths.length === 0 ? (
              <p className="text-xs text-[#5B616A]">
                Log at least one entry first to choose specific months.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableMonths.map((month) => {
                  const active = selectedMonths.includes(month.key);
                  return (
                    <button
                      key={month.key}
                      type="button"
                      onClick={() => toggleMonth(month.key)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                        active
                          ? 'bg-[#111315] text-white'
                          : 'bg-[#F6F6F3] text-[#374151] ring-1 ring-black/[0.08] hover:ring-[#059669]/40'
                      }`}
                    >
                      {active && <Check size={13} weight="bold" />}
                      <span>{month.label}</span>
                      <span className="font-mono opacity-70">({month.count})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Custom Date Range Inputs */}
        {filterMode === 'custom' && (
          <div className="pt-3 border-t border-black/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg animate-soft-reveal">
            <div>
              <label
                htmlFor="report-start-date"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                From Date
              </label>
              <input
                id="report-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-w-0 max-w-full appearance-none h-10 px-3.5 rounded-xl bg-[#F6F6F3] text-base sm:text-sm font-mono tabular-nums text-[#111315] ring-1 ring-black/[0.08] focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
            </div>
            <div>
              <label
                htmlFor="report-end-date"
                className="block text-xs font-medium text-[#374151] mb-1"
              >
                To Date
              </label>
              <input
                id="report-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-w-0 max-w-full appearance-none h-10 px-3.5 rounded-xl bg-[#F6F6F3] text-base sm:text-sm font-mono tabular-nums text-[#111315] ring-1 ring-black/[0.08] focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
            </div>
          </div>
        )}
      </BezelCard>

      {/* Live Visual Report Preview */}
      <BezelCard innerClassName="p-4 sm:p-7 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-black/[0.06]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#059669]/10 text-[#047857] flex items-center justify-center shrink-0">
              <FileText size={20} weight="light" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#111315]">
                Electricity Usage Report
              </h2>
              <p className="mt-0.5 text-xs text-[#5B616A] break-words">
                Period: <span className="font-medium text-[#111315]">{rangeLabel}</span> ·{' '}
                {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <p className="font-display text-base font-semibold text-[#111315]">
              No entries in this date range
            </p>
            <p className="text-sm text-[#5B616A]">
              Pick another month or date range above, or log your first purchase in Overview.
            </p>
          </div>
        ) : (
          <>
            {/* 4 Headline Report Figures */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] border border-black/[0.05] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A]">Total Paid</div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums text-[#111315] truncate">
                  <AnimatedNumber
                    value={reportMetrics.totalCost}
                    formatter={(v) => formatMoney(v, currency)}
                  />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] truncate">
                  {reportMetrics.purchaseCount}{' '}
                  {reportMetrics.purchaseCount === 1 ? 'purchase' : 'purchases'}
                </div>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] border border-black/[0.05] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A]">Units Bought</div>
                <div
                  className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums truncate"
                  style={{ color: colors.paidText }}
                >
                  <AnimatedNumber value={reportMetrics.totalBoughtKwh} formatter={formatKwh} />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] truncate">
                  {reportMetrics.avgRate > 0
                    ? `${formatMoney(reportMetrics.avgRate, currency)} / kWh avg`
                    : 'No purchases'}
                </div>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] border border-black/[0.05] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A]">Measured Usage</div>
                <div
                  className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums truncate"
                  style={{ color: colors.usageText }}
                >
                  <AnimatedNumber
                    value={filteredUsage.totalMeasuredUsedKwh}
                    formatter={formatKwh}
                  />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] truncate">
                  {avgDailyMeasuredKwh > 0
                    ? `~${formatKwh(avgDailyMeasuredKwh)}/day est.`
                    : `${reportMetrics.readingCount} ${reportMetrics.readingCount === 1 ? 'reading' : 'readings'}`}
                </div>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] border border-black/[0.05] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A]">Est. Usage Value</div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums text-[#111315] truncate">
                  {filteredUsage.totalEstimatedValueRand !== null ? (
                    <AnimatedNumber
                      value={filteredUsage.totalEstimatedValueRand}
                      formatter={(v) => formatMoney(v, currency)}
                    />
                  ) : (
                    '—'
                  )}
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] truncate">
                  {avgDailyMeasuredRand !== null
                    ? `~${formatMoney(avgDailyMeasuredRand, currency)}/day est.`
                    : 'From your buys'}
                </div>
              </div>
            </div>

            {/* Plain-English Report Highlights */}
            <div className="rounded-2xl p-4 bg-[#059669]/[0.06] border border-[#059669]/15 space-y-2">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-[#065F46]">
                <Sparkle size={15} weight="light" />
                Report Highlights
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[#374151]">
                <div>
                  <span className="text-[#5B616A]">Highest Est. Day: </span>
                  <span className="font-mono font-semibold text-[#111315]">
                    {peakUsageDay
                      ? `${formatHumanDate(peakUsageDay.date)} (~${formatKwh(peakUsageDay.usedKwh)})`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B616A]">Est. Daily Value: </span>
                  <span className="font-mono font-semibold text-[#111315]">
                    {avgDailyMeasuredRand !== null
                      ? `~${formatMoney(avgDailyMeasuredRand, currency)} / day`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B616A]">Projected Run-Out: </span>
                  <span className="font-mono font-semibold text-[#111315]">
                    {forecast.projectedRunOutDate
                      ? `${formatHumanDate(forecast.projectedRunOutDate)} (~${forecast.daysLeftFromToday ?? 0}d)`
                      : 'Add 2 readings to project'}
                  </span>
                </div>
              </div>
            </div>

            {/* Visual Report Chart — matches Overview ChartsPanel style (single y-axis, kWh or R) */}
            <div className="pt-1">
              <UsageOverTimeChart
                embedded
                usage={filteredUsage}
                granularity={granularity}
                currency={currency}
                chartAccents={chartAccents}
                testId="report-chart"
              />
            </div>

            {/* Mobile Period Breakdown List */}
            <div className="divide-y divide-black/[0.06] sm:hidden">
              {[...reportSummaries].reverse().map((row) => (
                <div key={row.key} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111315]">{row.label}</div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#5B616A]">
                      Bought {formatKwh(row.boughtKwh)} · Used {formatKwh(row.usedKwh)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#111315]">
                      {formatMoney(row.totalCost, currency)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A]">
                      {row.avgRate > 0 ? `${formatMoney(row.avgRate, currency)}/kWh` : '—'}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Period Breakdown Table */}
            <div className="hidden sm:block overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse min-w-[520px]">
                <thead>
                  <tr className="border-b border-black/[0.07] text-xs font-medium text-[#5B616A]">
                    <th className="py-2.5 pr-4">Period</th>
                    <th className="py-2.5 px-3 text-right">Bought</th>
                    <th className="py-2.5 px-3 text-right">Used</th>
                    <th className="py-2.5 px-3 text-right">Avg Rate</th>
                    <th className="py-2.5 pl-3 text-right">Total Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] text-sm">
                  {[...reportSummaries].reverse().map((row) => (
                    <tr key={row.key}>
                      <td className="py-3 pr-4 font-medium text-[#111315] whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#047857]">
                        {formatKwh(row.boughtKwh)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0369A1]">
                        {formatKwh(row.usedKwh)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5B616A]">
                        {row.avgRate > 0 ? `${formatMoney(row.avgRate, currency)}/kWh` : '—'}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-semibold tabular-nums text-[#111315]">
                        {formatMoney(row.totalCost, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </BezelCard>
    </div>
  );
}
