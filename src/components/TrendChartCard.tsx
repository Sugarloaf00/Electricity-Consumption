import React, { useState } from 'react';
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
import { Plus } from '@phosphor-icons/react';
import { CurrencyCode, Granularity, OverviewMetrics, PeriodSummary } from '../types/energy';
import { CURRENCIES, formatKwh, formatMoney } from '../utils/electricity';
import { AnimatedNumber } from './AnimatedNumber';
import { BezelCard, PrimaryPillButton } from './BezelCard';

interface TrendChartCardProps {
  summaries: PeriodSummary[];
  metrics: OverviewMetrics;
  granularity: Granularity;
  onChangeGranularity: (g: Granularity) => void;
  currency: CurrencyCode;
  theme: 'light' | 'dark';
  onOpenQuickLog: () => void;
  stepNumber?: number;
  className?: string;
}

type MetricView = 'both' | 'kwh' | 'cost';

export const TrendChartCard = React.memo(function TrendChartCard({
  summaries,
  metrics,
  granularity,
  onChangeGranularity,
  currency,
  theme,
  onOpenQuickLog,
  stepNumber,
  className = '',
}: TrendChartCardProps) {
  const [metricView, setMetricView] = useState<MetricView>('both');
  const currencySymbol = CURRENCIES[currency]?.symbol ?? 'R';

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(17,19,21,0.07)';
  const axisTick = isDark ? '#949BA6' : '#5B616A';
  const boughtBarFill = isDark ? '#10B981' : '#059669';
  const usedBarFill = isDark ? '#38BDF8' : '#0284C7';
  const lineStroke = isDark ? '#F59E0B' : '#D97706';

  const hasUsageReadings = summaries.some((s) => s.usedKwh > 0);

  const granLabel =
    granularity === 'daily'
      ? 'Day-to-Day'
      : granularity === 'weekly'
        ? 'Weekly'
        : 'Monthly';

  return (
    <BezelCard className={className} innerClassName="p-4 sm:p-6 flex flex-col">
      <div className="space-y-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
        <div className="flex items-start gap-2.5">
          {stepNumber !== undefined && (
            <span
              aria-hidden="true"
              className="mt-0.5 w-6 h-6 rounded-full bg-[#111315] dark:bg-emerald-500 text-white dark:text-[#08090B] font-mono text-xs font-semibold flex items-center justify-center shrink-0"
            >
              {stepNumber}
            </span>
          )}
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
              {stepNumber !== undefined
                ? `Step ${stepNumber}: Check Your Totals & ${granLabel} Trend`
                : `${granLabel} Consumption & Cost Trend`}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B616A] dark:text-[#949BA6]">
              Track meter balance, units bought, actual kWh used, and spending over time.
            </p>
          </div>
        </div>

        {/* 4 Smooth Animated KPI Tiles (Zero Monthly Budget) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] chart-card-hover">
            <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">Meter Balance</div>
            <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {metrics.currentMeterBalance !== null ? (
                <AnimatedNumber value={metrics.currentMeterBalance} formatter={formatKwh} />
              ) : (
                '0.0 kWh'
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6] truncate">
              {metrics.estimatedDaysLeft !== null
                ? `~${metrics.estimatedDaysLeft} ${metrics.estimatedDaysLeft === 1 ? 'day' : 'days'} left`
                : 'Adds up on purchase'}
            </div>
          </div>

          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] chart-card-hover">
            <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">This Month Spend</div>
            <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
              <AnimatedNumber
                value={metrics.currentMonthCost}
                formatter={(v) => formatMoney(v, currency)}
              />
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6] truncate">
              {formatKwh(metrics.currentMonthKwh)} bought
            </div>
          </div>

          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] chart-card-hover">
            <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">Actual Usage</div>
            <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums text-sky-700 dark:text-sky-400">
              <AnimatedNumber value={metrics.totalUsedKwh} formatter={formatKwh} />
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6] truncate">
              {metrics.avgDailyUsedKwh > 0
                ? `${formatKwh(metrics.avgDailyUsedKwh)} / day`
                : `${formatKwh(metrics.totalBoughtKwh)} bought`}
            </div>
          </div>

          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.05] dark:border-white/[0.06] chart-card-hover">
            <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">Avg Price / kWh</div>
            <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
              <AnimatedNumber
                value={metrics.avgRate}
                formatter={(v) => formatMoney(v, currency)}
              />
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6] truncate">
              {metrics.purchaseCount}{' '}
              {metrics.purchaseCount === 1 ? 'buy' : 'buys'} · {metrics.readingCount}{' '}
              {metrics.readingCount === 1 ? 'check' : 'checks'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Granularity Switcher */}
          <div
            role="group"
            aria-label="Chart timeframe"
            className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
          >
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeGranularity(item.id)}
                aria-pressed={granularity === item.id}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  granularity === item.id
                    ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
                    : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Metric View Switcher */}
          <div
            role="group"
            aria-label="Chart series"
            className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
          >
            {(
              [
                { id: 'both', label: 'Usage & Cost' },
                { id: 'kwh', label: 'kWh Only' },
                { id: 'cost', label: 'Cost Only' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMetricView(item.id)}
                aria-pressed={metricView === item.id}
                className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  metricView === item.id
                    ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
                    : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {summaries.length === 0 ? (
        <div className="flex-1 py-8 px-4 text-center flex flex-col items-center justify-center">
          <p className="font-display text-base font-semibold text-[#111315] dark:text-[#F4F5F7]">
            No electricity entries yet
          </p>
          <p className="mt-1.5 text-sm text-[#5B616A] dark:text-[#949BA6] max-w-md">
            Log a purchase or your current meter reading in Step 1 to see animated usage bars and
            spending trends appear here.
          </p>
          <div className="mt-5">
            <PrimaryPillButton
              onClick={onOpenQuickLog}
              icon={<Plus size={15} weight="light" />}
            >
              Log First Entry
            </PrimaryPillButton>
          </div>
        </div>
      ) : (
        <div className="flex-1 pt-4 flex flex-col">
          <div className="flex flex-wrap items-center gap-4 mb-3 text-xs text-[#5B616A] dark:text-[#949BA6]">
            {metricView !== 'cost' && (
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-3 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500"
                />
                Bought (kWh)
              </span>
            )}
            {metricView !== 'cost' && hasUsageReadings && (
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-3 h-2.5 rounded-xs bg-sky-600 dark:bg-sky-400"
                />
                Used (kWh)
              </span>
            )}
            {metricView !== 'kwh' && (
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-3.5 h-0.5 rounded-full bg-amber-600 dark:bg-amber-400"
                />
                Paid ({currencySymbol})
              </span>
            )}
          </div>

          <div
            key={`${granularity}-${metricView}`}
            className="w-full h-[225px] sm:h-[245px]"
            data-testid="trend-chart"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={summaries}
                margin={{ top: 8, right: 4, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis
                  dataKey="shortLabel"
                  interval="preserveStartEnd"
                  minTickGap={14}
                  tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                {metricView !== 'cost' && (
                  <YAxis
                    yAxisId="kwh"
                    orientation="left"
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={34}
                    tickFormatter={(v) => `${v}`}
                  />
                )}
                {metricView !== 'kwh' && (
                  <YAxis
                    yAxisId="cost"
                    orientation={metricView === 'cost' ? 'left' : 'right'}
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v) => `${currencySymbol}${v}`}
                  />
                )}
                <Tooltip
                  cursor={{
                    fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(17,19,21,0.04)',
                  }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as PeriodSummary;
                    return (
                      <div className="rounded-xl p-3.5 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                        <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                          {row.label}
                        </div>
                        <div className="mt-2 space-y-1 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-6">
                            <span className="text-[#5B616A] dark:text-[#949BA6]">Bought</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatKwh(row.boughtKwh)}
                            </span>
                          </div>
                          {row.usedKwh > 0 && (
                            <div className="flex items-center justify-between gap-6">
                              <span className="text-[#5B616A] dark:text-[#949BA6]">Used</span>
                              <span className="font-semibold text-sky-700 dark:text-sky-400">
                                {formatKwh(row.usedKwh)}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-6">
                            <span className="text-[#5B616A] dark:text-[#949BA6]">Paid</span>
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              {formatMoney(row.totalCost, currency)}
                            </span>
                          </div>
                          {row.endingBalance !== null && (
                            <div className="flex items-center justify-between gap-6 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
                              <span className="text-[#5B616A] dark:text-[#949BA6]">Meter Bal.</span>
                              <span className="text-[#111315] dark:text-[#F4F5F7]">
                                {formatKwh(row.endingBalance)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                {metricView !== 'cost' && (
                  <Bar
                    yAxisId="kwh"
                    dataKey="boughtKwh"
                    name="Bought (kWh)"
                    fill={boughtBarFill}
                    radius={[8, 8, 2, 2]}
                    maxBarSize={36}
                    isAnimationActive={true}
                    animationBegin={40}
                    animationDuration={850}
                    animationEasing="ease-out"
                  />
                )}
                {metricView !== 'cost' && hasUsageReadings && (
                  <Bar
                    yAxisId="kwh"
                    dataKey="usedKwh"
                    name="Used (kWh)"
                    fill={usedBarFill}
                    radius={[8, 8, 2, 2]}
                    maxBarSize={36}
                    isAnimationActive={true}
                    animationBegin={140}
                    animationDuration={850}
                    animationEasing="ease-out"
                  />
                )}
                {metricView !== 'kwh' && (
                  <Line
                    yAxisId="cost"
                    type="monotone"
                    dataKey="totalCost"
                    name={`Paid (${currencySymbol})`}
                    stroke={lineStroke}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: lineStroke, strokeWidth: 0 }}
                    activeDot={{
                      r: 6,
                      fill: lineStroke,
                      strokeWidth: 2,
                      stroke: isDark ? '#13161B' : '#FFFFFF',
                    }}
                    isAnimationActive={true}
                    animationBegin={180}
                    animationDuration={950}
                    animationEasing="ease-out"
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </BezelCard>
  );
});
