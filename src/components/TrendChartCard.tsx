import React, { useMemo } from 'react';
import { CurrencyCode, Granularity, OverviewMetrics } from '../types/energy';
import { ChartAccents, resolveChartColors } from '../utils/chartTheme';
import { formatKwh, formatMoney } from '../utils/electricity';
import {
  BalanceRunwayForecast,
  UsageCalculationResult,
  formatShortDate,
} from '../utils/usageAnalytics';
import { AnimatedNumber } from './AnimatedNumber';
import { BezelCard } from './BezelCard';
import { UsageOverTimeChart } from './ChartsPanel';

interface TrendChartCardProps {
  usage: UsageCalculationResult;
  forecast: BalanceRunwayForecast;
  metrics: OverviewMetrics;
  granularity: Granularity;
  onChangeGranularity: (g: Granularity) => void;
  currency: CurrencyCode;
  onOpenQuickLog: () => void;
  chartAccents?: ChartAccents;
  stepNumber?: number;
  className?: string;
}

export const TrendChartCard = React.memo(function TrendChartCard({
  usage,
  forecast,
  metrics,
  granularity,
  onChangeGranularity,
  currency,
  onOpenQuickLog,
  chartAccents,
  stepNumber,
  className = '',
}: TrendChartCardProps) {
  const colors = useMemo(() => resolveChartColors(chartAccents), [chartAccents]);

  const displayUnitsLeft =
    forecast.isAdjustedForToday && forecast.estimatedCurrentBalanceKwh !== null
      ? forecast.estimatedCurrentBalanceKwh
      : forecast.lastRecordedBalanceKwh;

  return (
    <BezelCard className={className} innerClassName="p-4 sm:p-6 flex flex-col">
      <div className="space-y-3 pb-4 border-b border-black/[0.06]">
        <div className="flex items-start gap-2.5">
          {stepNumber !== undefined && (
            <span
              aria-hidden="true"
              className="mt-0.5 w-6 h-6 rounded-full bg-[#111315] text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0"
            >
              {stepNumber}
            </span>
          )}
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#111315]">
              {stepNumber !== undefined
                ? `Step ${stepNumber}: Usage & Key Totals`
                : 'Usage & Key Totals'}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B616A]">
              Track remaining units, run-out date, and estimated electricity usage in kWh or R.
            </p>
          </div>
        </div>

        {/* 4 Clean Tabular KPI Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] border border-black/[0.05]">
            <div className="text-[11px] text-[#5B616A]">
              {forecast.isAdjustedForToday ? 'Est. Units Left' : 'Meter Balance'}
            </div>
            <div
              className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums"
              style={{ color: colors.paidText }}
            >
              {displayUnitsLeft !== null ? (
                <AnimatedNumber value={displayUnitsLeft} formatter={formatKwh} />
              ) : (
                '0.0 kWh'
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] truncate">
              {forecast.projectedRunOutDate
                ? `Runs out ${formatShortDate(forecast.projectedRunOutDate)}`
                : 'Adds up on purchase'}
            </div>
          </div>

          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] border border-black/[0.05]">
            <div className="text-[11px] text-[#5B616A]">Est. Daily Usage</div>
            <div
              className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums"
              style={{ color: colors.usageText }}
            >
              {forecast.dailyBurnRateKwh !== null ? (
                <AnimatedNumber value={forecast.dailyBurnRateKwh} formatter={formatKwh} />
              ) : (
                '0.0 kWh'
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] truncate">
              {usage.totalMeasuredUsedKwh > 0
                ? `${formatKwh(usage.totalMeasuredUsedKwh)} measured`
                : 'Needs 2 readings'}
            </div>
          </div>

          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] border border-black/[0.05]">
            <div className="text-[11px] text-[#5B616A]">This Month Paid</div>
            <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums text-[#111315]">
              <AnimatedNumber
                value={metrics.currentMonthCost}
                formatter={(v) => formatMoney(v, currency)}
              />
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] truncate">
              {formatKwh(metrics.currentMonthKwh)} bought
            </div>
          </div>

          <div className="rounded-xl px-3 py-2.5 bg-[#F6F6F3] border border-black/[0.05]">
            <div className="text-[11px] text-[#5B616A]">Avg Price / kWh</div>
            <div className="mt-0.5 font-mono text-base sm:text-lg font-semibold tabular-nums text-[#111315]">
              <AnimatedNumber
                value={metrics.avgRate}
                formatter={(v) => formatMoney(v, currency)}
              />
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5B616A] truncate">
              {metrics.purchaseCount}{' '}
              {metrics.purchaseCount === 1 ? 'buy' : 'buys'} · {metrics.readingCount}{' '}
              {metrics.readingCount === 1 ? 'read' : 'reads'}
            </div>
          </div>
        </div>
      </div>

      {/* Chart 1: Clean single-y-axis Usage over time (kWh or R) */}
      <div className="flex-1 pt-4">
        <UsageOverTimeChart
          embedded
          usage={usage}
          granularity={granularity}
          onChangeGranularity={onChangeGranularity}
          currency={currency}
          onOpenQuickLog={onOpenQuickLog}
          chartAccents={chartAccents}
          testId="trend-chart"
        />
      </div>
    </BezelCard>
  );
});
