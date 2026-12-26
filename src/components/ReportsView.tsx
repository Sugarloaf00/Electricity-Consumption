import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  PeriodSummary,
  ReportFilterMode,
} from '../types/energy';
import {
  CURRENCIES,
  aggregateEntries,
  buildCsvReport,
  computeOverviewMetrics,
  filterEntriesByReportRange,
  formatHumanDate,
  formatKwh,
  formatMoney,
  getAvailableMonths,
  getTodayIsoDate,
} from '../utils/electricity';
import { triggerFileDownload } from '../services/storage';
import { AnimatedNumber } from './AnimatedNumber';
import { BezelCard, PrimaryPillButton } from './BezelCard';

interface ReportsViewProps {
  entries: ElectricityEntry[];
  currency: CurrencyCode;
  theme: 'light' | 'dark';
  onStatusMessage: (msg: string) => void;
}

export function ReportsView({
  entries,
  currency,
  theme,
  onStatusMessage,
}: ReportsViewProps) {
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

  const reportSummaries = useMemo(
    () => aggregateEntries(filteredEntries, granularity),
    [filteredEntries, granularity]
  );

  const reportMetrics = useMemo(
    () => computeOverviewMetrics(filteredEntries),
    [filteredEntries]
  );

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

  const isDark = theme === 'dark';
  const currencySymbol = CURRENCIES[currency]?.symbol ?? 'R';
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(17,19,21,0.07)';
  const axisTick = isDark ? '#949BA6' : '#5B616A';
  const boughtFill = isDark ? '#10B981' : '#059669';
  const usedFill = isDark ? '#38BDF8' : '#0284C7';
  const costStroke = isDark ? '#F59E0B' : '#D97706';

  return (
    <div className="space-y-5 animate-soft-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
            Usage Reports
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#5B616A] dark:text-[#949BA6]">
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

      {/* Step 1: Filter & Date Range Controls */}
      <BezelCard className="no-print" innerClassName="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarBlank
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-emerald-600 dark:text-emerald-400 shrink-0"
            />
            <span className="font-display text-sm font-bold text-[#111315] dark:text-[#F4F5F7]">
              Choose What to Include
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Range Mode */}
            <div
              role="group"
              aria-label="Report date filter mode"
              className="inline-flex flex-wrap max-w-full p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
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
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                    filterMode === opt.id
                      ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
                      : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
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
              className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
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
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                    granularity === opt.id
                      ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
                      : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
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
          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] space-y-2.5 animate-soft-reveal">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5B616A] dark:text-[#949BA6]">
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
                  className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {selectedMonths.length === availableMonths.length ? 'Select Latest' : 'Select All'}
                </button>
              )}
            </div>
            {availableMonths.length === 0 ? (
              <p className="text-xs text-[#5B616A] dark:text-[#949BA6]">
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
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                        active
                          ? 'bg-[#111315] dark:bg-emerald-500 text-white dark:text-[#08090B]'
                          : 'bg-[#F6F6F3] dark:bg-[#0D1014] text-[#374151] dark:text-[#D1D5DB] ring-1 ring-black/[0.08] dark:ring-white/[0.1] hover:ring-emerald-600/40'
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
          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg animate-soft-reveal">
            <div>
              <label
                htmlFor="report-start-date"
                className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB] mb-1"
              >
                From Date
              </label>
              <input
                id="report-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-w-0 max-w-full appearance-none h-10 px-3.5 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] dark:[color-scheme:dark] text-base sm:text-sm font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label
                htmlFor="report-end-date"
                className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB] mb-1"
              >
                To Date
              </label>
              <input
                id="report-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-w-0 max-w-full appearance-none h-10 px-3.5 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] dark:[color-scheme:dark] text-base sm:text-sm font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}
      </BezelCard>

      {/* Live Visual Report Preview */}
      <BezelCard innerClassName="p-4 sm:p-7 space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileText size={20} weight="light" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
                Electricity Usage Report
              </h2>
              <p className="mt-0.5 text-xs text-[#5B616A] dark:text-[#949BA6] break-words">
                Period: <span className="font-medium text-[#111315] dark:text-[#F4F5F7]">{rangeLabel}</span> ·{' '}
                {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <p className="font-display text-base font-semibold text-[#111315] dark:text-[#F4F5F7]">
              No entries in this date range
            </p>
            <p className="text-sm text-[#5B616A] dark:text-[#949BA6]">
              Pick another month or date range above, or log your first purchase in Overview.
            </p>
          </div>
        ) : (
          <>
            {/* 4 Headline Report Figures */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A] dark:text-[#949BA6]">Total Paid</div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7] truncate">
                  <AnimatedNumber
                    value={reportMetrics.totalCost}
                    formatter={(v) => formatMoney(v, currency)}
                  />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] dark:text-[#949BA6] truncate">
                  {reportMetrics.purchaseCount}{' '}
                  {reportMetrics.purchaseCount === 1 ? 'purchase' : 'purchases'}
                </div>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A] dark:text-[#949BA6]">Units Bought</div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
                  <AnimatedNumber value={reportMetrics.totalBoughtKwh} formatter={formatKwh} />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] dark:text-[#949BA6] truncate">
                  Avg {formatKwh(reportMetrics.avgDailyKwh)} / day
                </div>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A] dark:text-[#949BA6]">Actual Used</div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums text-sky-700 dark:text-sky-400 truncate">
                  <AnimatedNumber value={reportMetrics.totalUsedKwh} formatter={formatKwh} />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] dark:text-[#949BA6] truncate">
                  {reportMetrics.readingCount}{' '}
                  {reportMetrics.readingCount === 1 ? 'meter check' : 'meter checks'}
                </div>
              </div>

              <div className="rounded-2xl p-3 sm:p-4 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] min-w-0">
                <div className="text-[11px] sm:text-xs text-[#5B616A] dark:text-[#949BA6]">Avg Price / kWh</div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7] truncate">
                  <AnimatedNumber
                    value={reportMetrics.avgRate}
                    formatter={(v) => formatMoney(v, currency)}
                  />
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#5B616A] dark:text-[#949BA6] truncate">
                  {reportMetrics.currentMeterBalance !== null
                    ? `Bal: ${formatKwh(reportMetrics.currentMeterBalance)}`
                    : '—'}
                </div>
              </div>
            </div>

            {/* Fun Plain-English Highlights */}
            <div className="rounded-2xl p-4 bg-emerald-600/[0.06] dark:bg-emerald-500/[0.08] border border-emerald-600/15 dark:border-emerald-400/20 space-y-2">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-emerald-800 dark:text-emerald-300">
                <Sparkle size={15} weight="light" />
                Report Highlights
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[#374151] dark:text-[#D1D5DB]">
                <div>
                  <span className="text-[#5B616A] dark:text-[#949BA6]">Peak Day: </span>
                  <span className="font-mono font-semibold text-[#111315] dark:text-[#F4F5F7]">
                    {reportMetrics.peakDay
                      ? `${formatHumanDate(reportMetrics.peakDay.date)} (${formatKwh(reportMetrics.peakDay.kwh)})`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#5B616A] dark:text-[#949BA6]">Daily Spend Avg: </span>
                  <span className="font-mono font-semibold text-[#111315] dark:text-[#F4F5F7]">
                    {formatMoney(reportMetrics.avgDailyCost, currency)} / day
                  </span>
                </div>
                <div>
                  <span className="text-[#5B616A] dark:text-[#949BA6]">Runway Estimate: </span>
                  <span className="font-mono font-semibold text-[#111315] dark:text-[#F4F5F7]">
                    {reportMetrics.estimatedDaysLeft !== null
                      ? `~${reportMetrics.estimatedDaysLeft} days left on meter`
                      : 'Add a meter reading to estimate'}
                  </span>
                </div>
              </div>
            </div>

            {/* Visual Report Chart */}
            <div
              key={`report-chart-${filterMode}-${granularity}-${filteredEntries.length}`}
              className="w-full h-[230px]"
              data-testid="report-chart"
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={reportSummaries}
                  margin={{ top: 8, right: 4, left: 0, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="shortLabel"
                    interval="preserveStartEnd"
                    minTickGap={14}
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                  />
                  <YAxis
                    yAxisId="kwh"
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={34}
                  />
                  <YAxis
                    yAxisId="cost"
                    orientation="right"
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v) => `${currencySymbol}${v}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0].payload as PeriodSummary;
                      return (
                        <div className="rounded-xl p-3 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                          <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                            {row.label}
                          </div>
                          <div className="mt-1 font-mono tabular-nums space-y-0.5">
                            <div className="text-emerald-700 dark:text-emerald-400">
                              Bought: {formatKwh(row.boughtKwh)}
                            </div>
                            {row.usedKwh > 0 && (
                              <div className="text-sky-700 dark:text-sky-400">
                                Used: {formatKwh(row.usedKwh)}
                              </div>
                            )}
                            <div className="text-amber-700 dark:text-amber-400 font-semibold">
                              Paid: {formatMoney(row.totalCost, currency)}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    yAxisId="kwh"
                    dataKey="boughtKwh"
                    fill={boughtFill}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={true}
                    animationDuration={850}
                    animationEasing="ease-out"
                  />
                  {reportSummaries.some((s) => s.usedKwh > 0) && (
                    <Bar
                      yAxisId="kwh"
                      dataKey="usedKwh"
                      fill={usedFill}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                      isAnimationActive={true}
                      animationBegin={120}
                      animationDuration={850}
                      animationEasing="ease-out"
                    />
                  )}
                  <Line
                    yAxisId="cost"
                    type="monotone"
                    dataKey="totalCost"
                    stroke={costStroke}
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: costStroke, strokeWidth: 0 }}
                    isAnimationActive={true}
                    animationBegin={160}
                    animationDuration={900}
                    animationEasing="ease-out"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Mobile Period Breakdown List */}
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] sm:hidden">
              {[...reportSummaries].reverse().map((row) => (
                <div key={row.key} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111315] dark:text-[#F4F5F7]">
                      {row.label}
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                      Bought {formatKwh(row.boughtKwh)} · Used {formatKwh(row.usedKwh)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                      {formatMoney(row.totalCost, currency)}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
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
                  <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-xs font-medium text-[#5B616A] dark:text-[#949BA6]">
                    <th className="py-2.5 pr-4">Period</th>
                    <th className="py-2.5 px-3 text-right">Bought</th>
                    <th className="py-2.5 px-3 text-right">Used</th>
                    <th className="py-2.5 px-3 text-right">Avg Rate</th>
                    <th className="py-2.5 pl-3 text-right">Total Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                  {[...reportSummaries].reverse().map((row) => (
                    <tr key={row.key}>
                      <td className="py-3 pr-4 font-medium text-[#111315] dark:text-[#F4F5F7] whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatKwh(row.boughtKwh)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                        {formatKwh(row.usedKwh)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                        {row.avgRate > 0 ? `${formatMoney(row.avgRate, currency)}/kWh` : '—'}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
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
