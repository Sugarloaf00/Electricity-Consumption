import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus } from '@phosphor-icons/react';
import { CurrencyCode, ElectricityEntry, Granularity } from '../types/energy';
import {
  CURRENCIES,
  formatHumanDate,
  formatKwh,
  formatMoney,
  getTodayIsoDate,
  round2,
} from '../utils/electricity';
import {
  BalanceRunwayForecast,
  BalanceRunwayPoint,
  MonthlySpendVsUsagePoint,
  PurchasePriceSummary,
  PurchaseUnitPricePoint,
  UsageCalculationResult,
  UsagePeriodPoint,
  buildBalanceRunwayForecast,
  buildMonthlyPaidVsUsedSeries,
  buildPurchaseUnitPriceSeries,
  buildUsagePeriodSeries,
  calculateReadingUsage,
  formatShortDate,
} from '../utils/usageAnalytics';
import {
  ChartAccents,
  ResolvedChartColors,
  resolveChartColors,
} from '../utils/chartTheme';
import { BezelCard, PrimaryPillButton } from './BezelCard';

export const CHART_COLORS = resolveChartColors();

export const AXIS_TICK_STYLE = {
  fill: CHART_COLORS.axisTick,
  fontSize: 11,
  fontFamily: 'JetBrains Mono, ui-monospace, monospace',
};

export function formatCompactRand(value: number, symbol = 'R'): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000) {
    const k = abs / 1000;
    const formatted = k >= 10 || Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '');
    return `${sign}${symbol}${formatted}k`;
  }
  return `${sign}${symbol}${Math.round(abs)}`;
}

export function formatCompactKwh(value: number): string {
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

function buildNiceRateTicks(minRate: number | null, maxRate: number | null): number[] {
  if (minRate === null || maxRate === null) return [0, 2, 4, 6];
  const spread = Math.max(0.25, maxRate - minRate);
  const step = spread <= 0.8 ? 0.25 : spread <= 2 ? 0.5 : 1;
  const low = Math.max(0, Math.floor((minRate - step * 0.6) / step) * step);
  const high = Math.ceil((maxRate + step * 0.6) / step) * step;
  const ticks: number[] = [];
  for (let v = low; v <= high + 0.0001; v += step) {
    ticks.push(round2(v));
  }
  return ticks.length >= 2 ? ticks : [low, round2(low + step)];
}

export type UsageUnit = 'kwh' | 'rand';

export interface UsageOverTimeChartProps {
  usage: UsageCalculationResult;
  granularity: Granularity;
  onChangeGranularity?: (g: Granularity) => void;
  currency?: CurrencyCode;
  unit?: UsageUnit;
  onChangeUnit?: (unit: UsageUnit) => void;
  onOpenQuickLog?: () => void;
  /** Compact mode embeds seamlessly inside another card (e.g. TrendChartCard or ReportsView) */
  embedded?: boolean;
  title?: string;
  subtitle?: string;
  testId?: string;
  chartAccents?: ChartAccents;
}

/**
 * Chart 1 (also shared with ReportsView):
 * Answers "How much do I use per day, week or month, in kWh and in R?"
 * Strictly one unit per y-axis (toggleable between kWh and R).
 */
export const UsageOverTimeChart = React.memo(function UsageOverTimeChart({
  usage,
  granularity,
  onChangeGranularity,
  currency = 'ZAR',
  unit: controlledUnit,
  onChangeUnit,
  onOpenQuickLog,
  embedded = false,
  title,
  subtitle,
  testId = 'chart-usage-over-time',
  chartAccents,
}: UsageOverTimeChartProps) {
  const [internalUnit, setInternalUnit] = useState<UsageUnit>('kwh');
  const unit = controlledUnit ?? internalUnit;
  const setUnit = onChangeUnit ?? setInternalUnit;

  const currencySymbol = CURRENCIES[currency]?.symbol ?? 'R';
  const colors = useMemo(() => resolveChartColors(chartAccents), [chartAccents]);

  const series = useMemo(
    () => buildUsagePeriodSeries(usage, granularity),
    [usage, granularity]
  );

  const periodNoun =
    granularity === 'daily' ? 'day' : granularity === 'weekly' ? 'week' : 'month';

  const avgMetric = useMemo(() => {
    if (series.length === 0) return null;
    if (unit === 'kwh') {
      const sum = series.reduce((acc, p) => acc + p.usedKwh, 0);
      return round2(sum / series.length);
    }
    const priced = series.filter((p) => p.estimatedValueRand !== null);
    if (priced.length === 0) return null;
    const sum = priced.reduce((acc, p) => acc + (p.estimatedValueRand ?? 0), 0);
    return round2(sum / priced.length);
  }, [series, unit]);

  const showRandMissingState = unit === 'rand' && !usage.hasPricing && series.length > 0;
  // When showing >31 daily estimate points, a stepped area chart cleanly reveals reading-interval plateaus without thin barcode stripes
  const useSteppedDailyArea = granularity === 'daily' && series.length > 31;
  const activeColor = unit === 'kwh' ? colors.usage : colors.paid;
  const gradientId = `usageAreaFill-${testId}-${unit}`;

  const defaultTitle =
    granularity === 'daily'
      ? 'Estimated Daily Usage'
      : granularity === 'weekly'
        ? 'Weekly Electricity Usage'
        : 'Monthly Electricity Usage';

  const defaultSubtitle =
    granularity === 'daily'
      ? 'Daily figures are estimates — usage between meter readings is spread evenly across those days.'
      : 'Totals built from your meter readings; multi-day spans are spread evenly across calendar days.';

  const renderUsageTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: unknown }>;
  }) => {
    if (!active || !payload || payload.length === 0 || !payload[0]?.payload) return null;
    const row = payload[0].payload as UsagePeriodPoint;
    return (
      <div className="rounded-xl p-3 bg-white border border-black/[0.08] shadow-lg text-xs max-w-[240px]">
        <div className="font-display font-semibold text-[#111315]">{row.label}</div>
        <div className="mt-0.5 text-[11px] text-[#5B616A]">
          {granularity === 'daily'
            ? row.maxIntervalSpanDays > 1
              ? `Estimate · spread across ${row.maxIntervalSpanDays} days`
              : 'Estimate · measured from meter reading'
            : `Estimated across ${row.daysCovered} ${row.daysCovered === 1 ? 'day' : 'days'}`}
        </div>
        <div className="mt-2 pt-2 border-t border-black/[0.06] space-y-1 font-mono tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#5B616A]">Est. used</span>
            <span className="font-semibold" style={{ color: colors.usageText }}>
              {formatKwh(row.usedKwh)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#5B616A]">Est. value</span>
            <span className="font-semibold" style={{ color: colors.paidText }}>
              {row.estimatedValueRand !== null
                ? formatMoney(row.estimatedValueRand, currency)
                : 'No purchase price'}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const content = (
    <div className="flex flex-col h-full">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-bold tracking-tight text-[#111315]">
            {title ?? defaultTitle}
          </h3>
          <p className="mt-0.5 text-xs text-[#5B616A] leading-relaxed">
            {subtitle ?? defaultSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onChangeGranularity && (
            <div
              role="group"
              aria-label="Usage timeframe"
              className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04]"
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
                  className={`min-h-[34px] px-2.5 sm:px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                    granularity === item.id
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#5B616A] hover:text-[#111315]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <div
            role="group"
            aria-label="Usage chart unit"
            className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04]"
          >
            {(
              [
                { id: 'kwh', label: 'kWh' },
                { id: 'rand', label: currencySymbol },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setUnit(item.id)}
                aria-pressed={unit === item.id}
                className={`min-h-[34px] min-w-[42px] px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                  unit === item.id
                    ? 'bg-white text-[#111315] shadow-xs'
                    : 'text-[#5B616A] hover:text-[#111315]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quiet metadata summary & single-unit legend */}
      {series.length > 0 && !showRandMissingState && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-[#5B616A]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: activeColor }}
              />
              <span>
                {unit === 'kwh'
                  ? granularity === 'daily'
                    ? 'Est. daily usage (kWh)'
                    : 'Usage (kWh, est.)'
                  : granularity === 'daily'
                    ? `Est. daily cost (${currencySymbol})`
                    : `Est. cost (${currencySymbol})`}
              </span>
            </span>

            {avgMetric !== null && (
              <>
                <span aria-hidden="true" className="text-black/20">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[#111315]">
                  Avg{' '}
                  {unit === 'kwh'
                    ? formatKwh(avgMetric)
                    : formatMoney(avgMetric, currency)}{' '}
                  / {periodNoun}
                </span>
              </>
            )}
          </div>

          <span className="text-[11px] font-mono tabular-nums text-[#5B616A]">
            Y-axis: {unit === 'kwh' ? 'kWh' : currencySymbol}
          </span>
        </div>
      )}

      {/* Missing purchase notice if any interval was skipped */}
      {usage.missingPurchaseIntervals.length > 0 && series.length > 0 && (
        <p className="mt-2 text-[11px] text-[#B45309]">
          {usage.missingPurchaseIntervals.length}{' '}
          {usage.missingPurchaseIntervals.length === 1 ? 'reading gap was' : 'reading gaps were'}{' '}
          skipped because meter balance increased without a logged purchase.
        </p>
      )}

      {/* Chart Body / Empty States */}
      {series.length === 0 ? (
        <div className="flex-1 min-h-[210px] py-8 px-4 text-center flex flex-col items-center justify-center">
          <p className="font-display text-sm sm:text-base font-semibold text-[#111315]">
            {usage.readingCount === 0
              ? 'No meter readings logged yet'
              : 'Log one more meter reading to see usage'}
          </p>
          <p className="mt-1 text-xs sm:text-sm text-[#5B616A] max-w-md">
            Usage is only known between two meter readings. Log your current meter kWh to measure
            daily, weekly, and monthly consumption.
          </p>
          {onOpenQuickLog && (
            <div className="mt-4">
              <PrimaryPillButton
                size="sm"
                onClick={onOpenQuickLog}
                icon={<Plus size={14} weight="light" />}
              >
                Log Meter Reading
              </PrimaryPillButton>
            </div>
          )}
        </div>
      ) : showRandMissingState ? (
        <div className="flex-1 min-h-[210px] py-8 px-4 text-center flex flex-col items-center justify-center">
          <p className="font-display text-sm sm:text-base font-semibold text-[#111315]">
            No purchase price logged yet
          </p>
          <p className="mt-1 text-xs sm:text-sm text-[#5B616A] max-w-md">
            Cost estimates in {currencySymbol} are calculated strictly from your own electricity purchases. Log at least
            one purchase, or switch back to kWh.
          </p>
        </div>
      ) : (
        <div
          key={`${granularity}-${unit}-${series.length}`}
          className="w-full h-[230px] sm:h-[255px] mt-3"
          data-testid={testId}
        >
          <ResponsiveContainer width="100%" height="100%">
            {useSteppedDailyArea ? (
              <ComposedChart
                data={series}
                margin={{ top: 10, right: 24, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={activeColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={activeColor} stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={CHART_COLORS.grid}
                />
                <XAxis
                  dataKey="shortLabel"
                  interval="preserveStartEnd"
                  minTickGap={30}
                  padding={{ left: 6, right: 8 }}
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  width={unit === 'kwh' ? 38 : 50}
                  domain={[0, 'auto']}
                  tickFormatter={(v) =>
                    unit === 'kwh'
                      ? formatCompactKwh(Number(v))
                      : formatCompactRand(Number(v), currencySymbol)
                  }
                />
                {avgMetric !== null && avgMetric > 0 && (
                  <ReferenceLine
                    y={avgMetric}
                    stroke={CHART_COLORS.avgLine}
                    strokeDasharray="4 4"
                    strokeOpacity={0.75}
                  />
                )}
                <Tooltip content={renderUsageTooltip} />
                <Area
                  type="stepAfter"
                  dataKey={unit === 'kwh' ? 'usedKwh' : 'estimatedValueRand'}
                  name={unit === 'kwh' ? 'Est. daily usage (kWh)' : `Est. daily cost (${currencySymbol})`}
                  stroke={activeColor}
                  strokeWidth={2}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  activeDot={{ r: 4.5, fill: activeColor, stroke: '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            ) : (
              <BarChart
                data={series}
                margin={{ top: 10, right: 24, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={CHART_COLORS.grid}
                />
                <XAxis
                  dataKey="shortLabel"
                  interval="preserveStartEnd"
                  minTickGap={24}
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  width={unit === 'kwh' ? 38 : 50}
                  tickFormatter={(v) =>
                    unit === 'kwh'
                      ? formatCompactKwh(Number(v))
                      : formatCompactRand(Number(v), currencySymbol)
                  }
                />
                {avgMetric !== null && avgMetric > 0 && (
                  <ReferenceLine
                    y={avgMetric}
                    stroke={CHART_COLORS.avgLine}
                    strokeDasharray="4 4"
                    strokeOpacity={0.75}
                  />
                )}
                <Tooltip
                  cursor={{ fill: CHART_COLORS.cursorFill }}
                  content={renderUsageTooltip}
                />
                <Bar
                  dataKey={unit === 'kwh' ? 'usedKwh' : 'estimatedValueRand'}
                  name={unit === 'kwh' ? 'Est. usage (kWh)' : `Est. cost (${currencySymbol})`}
                  fill={activeColor}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={false}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return <BezelCard innerClassName="p-4 sm:p-6">{content}</BezelCard>;
});

interface UnitsRunwayChartProps {
  forecast: BalanceRunwayForecast;
  currency: CurrencyCode;
  colors: ResolvedChartColors;
  className?: string;
}

/**
 * Chart 2:
 * Answers "How many units are left, and on what date will they run out?"
 * Single Y-axis (kWh): solid recorded meter balance + dashed run-out projection to 0 kWh.
 */
const UnitsRunwayChart = React.memo(function UnitsRunwayChart({
  forecast,
  currency,
  colors,
  className = '',
}: UnitsRunwayChartProps) {
  // Deduplicate adjacent same-day x-axis tick labels while preserving every chronological point & full tooltip
  const labelByKey = useMemo(() => {
    const map = new Map<string, string>();
    let prevLabel = '';
    for (const pt of forecast.points) {
      if (pt.shortLabel === prevLabel) {
        map.set(pt.key, '');
      } else {
        map.set(pt.key, pt.shortLabel);
        prevLabel = pt.shortLabel;
      }
    }
    return map;
  }, [forecast.points]);

  const headlineUnits =
    forecast.isAdjustedForToday && forecast.estimatedCurrentBalanceKwh !== null
      ? forecast.estimatedCurrentBalanceKwh
      : forecast.lastRecordedBalanceKwh;

  return (
    <BezelCard className={className} innerClassName="p-4 sm:p-6 flex flex-col">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-3 border-b border-black/[0.06]">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-bold tracking-tight text-[#111315]">
            Units Left & Projected Run-Out Date
          </h3>
          <p className="mt-0.5 text-xs text-[#5B616A]">
            Meter balance climbs when you buy units and slopes down at your recent daily usage rate.
          </p>
        </div>

        {/* Clean typographic answer summary (zero pills) */}
        {forecast.lastRecordedBalanceKwh !== null && (
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 shrink-0">
            <div>
              <div className="text-[11px] text-[#5B616A]">
                {forecast.isAdjustedForToday ? 'Est. units left today' : 'Units on meter'}
              </div>
              <div
                className="font-mono text-lg sm:text-xl font-semibold tabular-nums"
                style={{ color: colors.paidText }}
              >
                {formatKwh(headlineUnits ?? 0)}
              </div>
              {forecast.isAdjustedForToday && forecast.lastEventDate && (
                <div className="text-[11px] font-mono tabular-nums text-[#5B616A]">
                  Recorded {formatKwh(forecast.lastRecordedBalanceKwh)} on{' '}
                  {formatShortDate(forecast.lastEventDate)}
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] text-[#5B616A]">Projected run-out</div>
              <div
                className="font-mono text-lg sm:text-xl font-semibold tabular-nums"
                style={{ color: colors.rateText }}
              >
                {forecast.projectedRunOutDate
                  ? formatHumanDate(forecast.projectedRunOutDate)
                  : 'Needs 2 readings'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#5B616A]">
                {forecast.dailyBurnRateKwh !== null && forecast.daysLeftFromToday !== null
                  ? forecast.daysLeftFromToday === 0
                    ? `Due now · ${formatKwh(forecast.dailyBurnRateKwh)}/day est.`
                    : `~${forecast.daysLeftFromToday} ${forecast.daysLeftFromToday === 1 ? 'day' : 'days'} left · ${formatKwh(forecast.dailyBurnRateKwh)}/day`
                  : 'Log another reading to project'}
              </div>
            </div>
          </div>
        )}
      </div>

      {forecast.points.length === 0 ? (
        <div className="flex-1 min-h-[210px] py-8 px-4 text-center flex flex-col items-center justify-center">
          <p className="font-display text-sm font-semibold text-[#111315]">
            No balance history yet
          </p>
          <p className="mt-1 text-xs text-[#5B616A] max-w-md">
            Log a meter reading or purchase to track remaining kWh and forecast when you will run
            out.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[#5B616A]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-3.5 h-0.5 rounded-full"
                  style={{ backgroundColor: colors.balance }}
                />
                Recorded balance (kWh)
              </span>
              {forecast.projectedRunOutDate && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-4 border-t-2 border-dashed"
                    style={{ borderColor: colors.forecast }}
                  />
                  Projected run-out (est.)
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#5B616A]">
              Y-axis: kWh
            </span>
          </div>

          <div
            key={`runway-${forecast.points.length}`}
            className="w-full h-[230px] sm:h-[255px] mt-2"
            data-testid="chart-units-runway"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={forecast.points}
                margin={{ top: 10, right: 28, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="runwayBalanceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors.balance} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={colors.balance} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={CHART_COLORS.grid}
                />
                <XAxis
                  dataKey="key"
                  interval="preserveStartEnd"
                  minTickGap={30}
                  padding={{ left: 10, right: 12 }}
                  tick={AXIS_TICK_STYLE}
                  tickFormatter={(k) => labelByKey.get(String(k)) ?? ''}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                  domain={[0, 'auto']}
                  tickFormatter={(v) => formatCompactKwh(Number(v))}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0].payload as BalanceRunwayPoint;
                    const balanceVal =
                      pt.actualBalance !== null ? pt.actualBalance : pt.projectedBalance ?? 0;
                    return (
                      <div className="rounded-xl p-3 bg-white border border-black/[0.08] shadow-lg text-xs max-w-[240px]">
                        <div className="font-display font-semibold text-[#111315]">
                          {pt.fullLabel}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#5B616A]">
                          {pt.kind === 'purchase'
                            ? 'Purchase added to meter'
                            : pt.kind === 'reading'
                              ? 'Meter reading'
                              : 'Projected balance (estimate)'}
                        </div>
                        <div className="mt-2 pt-2 border-t border-black/[0.06] space-y-1 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#5B616A]">
                              {pt.kind === 'forecast' ? 'Est. left' : 'Balance'}
                            </span>
                            <span
                              className="font-semibold"
                              style={{
                                color:
                                  pt.kind === 'forecast' ? colors.rateText : colors.paidText,
                              }}
                            >
                              {formatKwh(balanceVal)}
                            </span>
                          </div>
                          {pt.kind === 'purchase' && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#5B616A]">Top-up</span>
                              <span className="text-[#111315]">
                                +{formatKwh(pt.boughtKwh)} ({formatMoney(pt.cost, currency)})
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="linear"
                  dataKey="actualBalance"
                  name="Recorded balance (kWh)"
                  stroke={colors.balance}
                  strokeWidth={2.25}
                  fill="url(#runwayBalanceFill)"
                  connectNulls={false}
                  dot={{ r: 3.5, fill: colors.balance, strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: colors.balance, stroke: '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="projectedBalance"
                  name="Projected run-out (kWh)"
                  stroke={colors.forecast}
                  strokeWidth={2.25}
                  strokeDasharray="6 5"
                  connectNulls={false}
                  dot={{ r: 4, fill: '#FFFFFF', stroke: colors.forecast, strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: colors.forecast, stroke: '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </BezelCard>
  );
});

interface MonthlyPaidVsUsedChartProps {
  data: MonthlySpendVsUsagePoint[];
  hasPricing: boolean;
  currency: CurrencyCode;
  colors: ResolvedChartColors;
}

/**
 * Chart 3:
 * Answers "What did I pay each month compared with the value of what I used?"
 * Single Y-axis (R): grouped bars comparing monthly Cash Paid vs Estimated Value Used.
 */
const MonthlyPaidVsUsedChart = React.memo(function MonthlyPaidVsUsedChart({
  data,
  hasPricing,
  currency,
  colors,
}: MonthlyPaidVsUsedChartProps) {
  const currencySymbol = CURRENCIES[currency]?.symbol ?? 'R';

  const totals = useMemo(() => {
    const paid = round2(data.reduce((s, d) => s + d.paidRand, 0));
    const used = round2(data.reduce((s, d) => s + d.usedValueRand, 0));
    return { paid, used, diff: round2(paid - used) };
  }, [data]);

  return (
    <BezelCard innerClassName="p-4 sm:p-6 flex flex-col h-full">
      <div className="pb-3 border-b border-black/[0.06]">
        <h3 className="font-display text-sm sm:text-base font-bold tracking-tight text-[#111315]">
          Monthly Paid vs Value Used
        </h3>
        <p className="mt-0.5 text-xs text-[#5B616A]">
          Compare cash spent on top-ups with the estimated {currencySymbol} value of electricity used each
          month.
        </p>

        {data.length > 0 && hasPricing && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#5B616A]">
            <span>
              Paid{' '}
              <strong style={{ color: colors.paidText }}>
                {formatMoney(totals.paid, currency)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-black/20">
              ·
            </span>
            <span>
              Est. used{' '}
              <strong style={{ color: colors.usageText }}>
                {formatMoney(totals.used, currency)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-black/20">
              ·
            </span>
            <span className="text-[#111315]">
              {totals.diff >= 0
                ? `+${formatMoney(totals.diff, currency)} credit built`
                : `${formatMoney(totals.diff, currency)} credit drawn`}
            </span>
          </div>
        )}
      </div>

      {data.length === 0 || !hasPricing ? (
        <div className="flex-1 min-h-[210px] py-8 px-4 text-center flex flex-col items-center justify-center">
          <p className="font-display text-sm font-semibold text-[#111315]">
            No monthly comparison yet
          </p>
          <p className="mt-1 text-xs text-[#5B616A] max-w-sm">
            Log purchases and meter readings to see what you paid each month beside the value of
            units consumed.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[#5B616A]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: colors.paid }}
                />
                Paid ({currencySymbol})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: colors.usage }}
                />
                Value used ({currencySymbol}, est.)
              </span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#5B616A]">
              Y-axis: {currencySymbol}
            </span>
          </div>

          <div
            key={`monthly-cmp-${data.length}`}
            className="w-full h-[230px] sm:h-[250px] mt-2"
            data-testid="chart-monthly-paid-vs-used"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                barGap={4}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={CHART_COLORS.grid}
                />
                <XAxis
                  dataKey="shortLabel"
                  interval="preserveStartEnd"
                  minTickGap={16}
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  width={50}
                  tickFormatter={(v) => formatCompactRand(Number(v), currencySymbol)}
                />
                <Tooltip
                  cursor={{ fill: CHART_COLORS.cursorFill }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as MonthlySpendVsUsagePoint;
                    return (
                      <div className="rounded-xl p-3 bg-white border border-black/[0.08] shadow-lg text-xs max-w-[250px]">
                        <div className="font-display font-semibold text-[#111315]">
                          {row.label}
                        </div>
                        <div className="mt-2 pt-2 border-t border-black/[0.06] space-y-1 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#5B616A]">Paid</span>
                            <span className="font-semibold" style={{ color: colors.paidText }}>
                              {formatMoney(row.paidRand, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#5B616A]">Value used (est.)</span>
                            <span className="font-semibold" style={{ color: colors.usageText }}>
                              {formatMoney(row.usedValueRand, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-[11px] text-[#5B616A]">
                            <span>Units</span>
                            <span>
                              +{formatKwh(row.boughtKwh)} / -{formatKwh(row.usedKwh)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-black/[0.06]">
                            <span className="text-[#5B616A]">Net credit</span>
                            <span className="font-semibold text-[#111315]">
                              {row.netCreditDiffRand >= 0
                                ? `+${formatMoney(row.netCreditDiffRand, currency)}`
                                : formatMoney(row.netCreditDiffRand, currency)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="paidRand"
                  name={`Paid (${currencySymbol})`}
                  fill={colors.paid}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="usedValueRand"
                  name={`Value used (${currencySymbol}, est.)`}
                  fill={colors.usage}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </BezelCard>
  );
});

interface PurchaseUnitPriceChartProps {
  summary: PurchasePriceSummary;
  currency: CurrencyCode;
  colors: ResolvedChartColors;
}

/**
 * Chart 4:
 * Answers "What did each purchase cost me per kWh?"
 * Single Y-axis (R/kWh): every individual purchase plotted with weighted average reference line.
 */
const PurchaseUnitPriceChart = React.memo(function PurchaseUnitPriceChart({
  summary,
  currency,
  colors,
}: PurchaseUnitPriceChartProps) {
  const currencySymbol = CURRENCIES[currency]?.symbol ?? 'R';

  const labelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const pt of summary.points) {
      map.set(pt.id, pt.shortLabel);
    }
    return map;
  }, [summary.points]);

  const yTicks = useMemo(
    () => buildNiceRateTicks(summary.minRate, summary.maxRate),
    [summary.minRate, summary.maxRate]
  );

  const yDomain: [number, number] = [yTicks[0], yTicks[yTicks.length - 1]];

  return (
    <BezelCard innerClassName="p-4 sm:p-6 flex flex-col h-full">
      <div className="pb-3 border-b border-black/[0.06]">
        <h3 className="font-display text-sm sm:text-base font-bold tracking-tight text-[#111315]">
          Cost per kWh by Purchase
        </h3>
        <p className="mt-0.5 text-xs text-[#5B616A]">
          Effective {currencySymbol} paid per kWh for each top-up — calculated directly from your logs.
        </p>

        {summary.weightedAvgRate !== null && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#5B616A]">
            <span>
              Weighted avg{' '}
              <strong style={{ color: colors.rateText }}>
                {formatMoney(summary.weightedAvgRate, currency)}/kWh
              </strong>
            </span>
            {summary.minRate !== null && summary.maxRate !== null && (
              <>
                <span aria-hidden="true" className="text-black/20">
                  ·
                </span>
                <span>
                  Range {formatMoney(summary.minRate, currency)} –{' '}
                  {formatMoney(summary.maxRate, currency)}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {summary.points.length === 0 ? (
        <div className="flex-1 min-h-[210px] py-8 px-4 text-center flex flex-col items-center justify-center">
          <p className="font-display text-sm font-semibold text-[#111315]">
            No purchases logged yet
          </p>
          <p className="mt-1 text-xs text-[#5B616A] max-w-sm">
            Log a prepaid electricity purchase to track what each top-up actually cost you per kWh.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[#5B616A]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: colors.rate }}
                />
                Purchase rate ({currencySymbol}/kWh)
              </span>
              {summary.weightedAvgRate !== null && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-4 border-t border-dashed border-[#64748B]"
                  />
                  Weighted avg
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#5B616A]">
              Y-axis: {currencySymbol}/kWh
            </span>
          </div>

          <div
            key={`purchase-rate-${summary.points.length}`}
            className="w-full h-[230px] sm:h-[250px] mt-2"
            data-testid="chart-purchase-price"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={summary.points}
                margin={{ top: 10, right: 28, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={CHART_COLORS.grid}
                />
                <XAxis
                  dataKey="id"
                  interval="preserveStartEnd"
                  minTickGap={26}
                  padding={{ left: 10, right: 12 }}
                  tick={AXIS_TICK_STYLE}
                  tickFormatter={(id) => labelById.get(String(id)) ?? String(id)}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  tick={AXIS_TICK_STYLE}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  ticks={yTicks}
                  domain={yDomain}
                  tickFormatter={(v) => `${currencySymbol}${Number(v).toFixed(2)}`}
                />
                {summary.weightedAvgRate !== null && (
                  <ReferenceLine
                    y={summary.weightedAvgRate}
                    stroke={CHART_COLORS.avgLine}
                    strokeDasharray="4 4"
                    strokeOpacity={0.75}
                  />
                )}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0].payload as PurchaseUnitPricePoint;
                    return (
                      <div className="rounded-xl p-3 bg-white border border-black/[0.08] shadow-lg text-xs max-w-[240px]">
                        <div className="font-display font-semibold text-[#111315]">
                          {pt.fullLabel}
                        </div>
                        <div className="mt-2 pt-2 border-t border-black/[0.06] space-y-1 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#5B616A]">Price / kWh</span>
                            <span className="font-semibold" style={{ color: colors.rateText }}>
                              {formatMoney(pt.ratePerKwh, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#5B616A]">Paid</span>
                            <span className="text-[#111315]">
                              {formatMoney(pt.cost, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#5B616A]">Received</span>
                            <span style={{ color: colors.paidText }}>{formatKwh(pt.kwh)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-black/[0.06]">
                            <span className="text-[#5B616A]">vs avg</span>
                            <span className="text-[#111315]">
                              {pt.diffFromAvg > 0
                                ? `+${formatMoney(pt.diffFromAvg, currency)}`
                                : formatMoney(pt.diffFromAvg, currency)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="ratePerKwh"
                  name={`Price (${currencySymbol}/kWh)`}
                  stroke={colors.rate}
                  strokeWidth={2.25}
                  dot={{ r: 4.5, fill: colors.rate, stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: colors.rate, stroke: '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </BezelCard>
  );
});

export interface ChartsPanelProps {
  entries: ElectricityEntry[];
  usage?: UsageCalculationResult;
  forecast?: BalanceRunwayForecast;
  granularity: Granularity;
  onChangeGranularity: (g: Granularity) => void;
  currency?: CurrencyCode;
  stepNumber?: number;
  /** When false, renders Charts 2–4 cleanly while Chart 1 sits in the hero bento above */
  includeUsageChart?: boolean;
  onOpenQuickLog?: () => void;
  chartAccents?: ChartAccents;
}

/**
 * Unified 4-question electricity charts panel:
 * 1. Usage per day/week/month (kWh & R, single y-axis, labeled estimates)
 * 2. Units left & projected run-out date
 * 3. Monthly paid vs estimated value used
 * 4. Cost per kWh for each purchase
 */
export const ChartsPanel = React.memo(function ChartsPanel({
  entries,
  usage: providedUsage,
  forecast: providedForecast,
  granularity,
  onChangeGranularity,
  currency = 'ZAR',
  stepNumber,
  includeUsageChart = true,
  onOpenQuickLog,
  chartAccents,
}: ChartsPanelProps) {
  const colors = useMemo(() => resolveChartColors(chartAccents), [chartAccents]);

  const usage = useMemo(
    () => providedUsage ?? calculateReadingUsage(entries),
    [providedUsage, entries]
  );

  const forecast = useMemo(
    () => providedForecast ?? buildBalanceRunwayForecast(entries, usage, getTodayIsoDate()),
    [providedForecast, entries, usage]
  );

  const monthlyPaidVsUsed = useMemo(
    () => buildMonthlyPaidVsUsedSeries(entries, usage),
    [entries, usage]
  );

  const purchasePrices = useMemo(
    () => buildPurchaseUnitPriceSeries(entries),
    [entries]
  );

  return (
    <section
      id="step-3"
      aria-label="Electricity insights and forecasts"
      className="space-y-4 scroll-mt-20 animate-soft-reveal animate-delay-1"
      data-testid="charts-panel"
    >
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
              ? `Step ${stepNumber}: Balance Runway, Monthly Spend & Unit Price`
              : 'Electricity Insights & Forecasts'}
          </h2>
          <p className="text-xs text-[#5B616A]">
            One unit per chart — see when your units run out, monthly cash vs value used, and each
            purchase price.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {includeUsageChart && (
          <div className="lg:col-span-2 min-w-0">
            <UsageOverTimeChart
              usage={usage}
              granularity={granularity}
              onChangeGranularity={onChangeGranularity}
              currency={currency}
              onOpenQuickLog={onOpenQuickLog}
              chartAccents={chartAccents}
            />
          </div>
        )}

        <div className="lg:col-span-2 min-w-0">
          <UnitsRunwayChart forecast={forecast} currency={currency} colors={colors} />
        </div>

        <div className="min-w-0">
          <MonthlyPaidVsUsedChart
            data={monthlyPaidVsUsed}
            hasPricing={usage.hasPricing}
            currency={currency}
            colors={colors}
          />
        </div>

        <div className="min-w-0">
          <PurchaseUnitPriceChart summary={purchasePrices} currency={currency} colors={colors} />
        </div>
      </div>
    </section>
  );
});
