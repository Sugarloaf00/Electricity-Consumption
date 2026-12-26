import React, { useMemo, useRef } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CaretLeft,
  CaretRight,
  ChartBarHorizontal,
  ChartLineUp,
  ChartPieSlice,
  Gauge,
  TrendUp,
} from '@phosphor-icons/react';
import {
  CurrencyCode,
  ElectricityEntry,
  Granularity,
  PeriodSummary,
  ReconciledEntry,
} from '../types/energy';
import {
  CURRENCIES,
  buildCumulativeSeries,
  buildMeterBalanceSeries,
  buildSpendShareSlices,
  formatKwh,
  formatMoney,
} from '../utils/electricity';
import { BezelCard } from './BezelCard';

interface ChartsCarouselRowProps {
  entries: ElectricityEntry[];
  reconciledEntries?: ReconciledEntry[];
  summaries: PeriodSummary[];
  granularity: Granularity;
  currency: CurrencyCode;
  theme: 'light' | 'dark';
  stepNumber?: number;
}

const LIGHT_SLICE_COLORS = ['#059669', '#D97706', '#0284C7', '#475569', '#E11D48', '#6366F1'];
const DARK_SLICE_COLORS = ['#10B981', '#F59E0B', '#38BDF8', '#94A3B8', '#FB7185', '#818CF8'];

export const ChartsCarouselRow = React.memo(function ChartsCarouselRow({
  entries,
  reconciledEntries,
  summaries,
  granularity,
  currency,
  theme,
  stepNumber,
}: ChartsCarouselRowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isDark = theme === 'dark';
  const currencySymbol = CURRENCIES[currency]?.symbol ?? 'R';
  const sliceColors = isDark ? DARK_SLICE_COLORS : LIGHT_SLICE_COLORS;
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(17,19,21,0.07)';
  const axisTick = isDark ? '#949BA6' : '#5B616A';
  const emeraldStroke = isDark ? '#10B981' : '#059669';
  const skyStroke = isDark ? '#38BDF8' : '#0284C7';
  const amberStroke = isDark ? '#F59E0B' : '#D97706';

  const granNoun =
    granularity === 'daily' ? 'day' : granularity === 'weekly' ? 'week' : 'month';

  const spendSlices = useMemo(() => buildSpendShareSlices(summaries, 5), [summaries]);
  const cumulativeSeries = useMemo(() => buildCumulativeSeries(summaries), [summaries]);
  const meterBalanceSeries = useMemo(
    () => buildMeterBalanceSeries(entries, reconciledEntries),
    [entries, reconciledEntries]
  );
  const rateSeries = useMemo(
    () => cumulativeSeries.filter((pt) => pt.avgRate > 0),
    [cumulativeSeries]
  );

  const totalSpend = useMemo(
    () => spendSlices.reduce((sum, slice) => sum + slice.value, 0),
    [spendSlices]
  );

  const handleScroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(320, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === 'right' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  return (
    <section
      id="step-3"
      aria-label="Additional electricity charts"
      className="space-y-3 scroll-mt-20 animate-soft-reveal animate-delay-1"
    >
      <div className="flex items-center justify-between gap-3">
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
                ? `Step ${stepNumber}: Explore More Charts`
                : 'More Charts & Breakdowns'}
            </h2>
            <p className="text-xs text-[#5B616A] dark:text-[#949BA6]">
              Scroll sideways for Pie share, Meter Balance, Bought vs Used, Cumulative spend, and Rate trend
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => handleScroll('left')}
            aria-label="Scroll charts left"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-white dark:bg-[#13161B] text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] hover:bg-black/[0.03] dark:hover:bg-white/[0.06] active:scale-[0.95] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer"
          >
            <CaretLeft size={16} weight="light" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll('right')}
            aria-label="Scroll charts right"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-white dark:bg-[#13161B] text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] hover:bg-black/[0.03] dark:hover:bg-white/[0.06] active:scale-[0.95] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer"
          >
            <CaretRight size={16} weight="light" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        data-testid="charts-carousel"
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 scroll-smooth charts-scroll"
      >
        {/* 1. Pie / Donut Chart — Spending Share */}
        <BezelCard
          className="w-[86vw] max-w-[390px] sm:w-[390px] lg:w-[410px] shrink-0 snap-start chart-card-hover"
          innerClassName="p-4 sm:p-5 flex flex-col justify-between min-h-[285px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
                Spending Share
              </h3>
              <p className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                Share of total Rand spent by {granNoun}
              </p>
            </div>
            <ChartPieSlice
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
            />
          </div>

          {spendSlices.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-4 py-6 text-xs text-[#5B616A] dark:text-[#949BA6]">
              Log a purchase in Step 1 to see your spending breakdown pie chart.
            </div>
          ) : (
            <div
              key={`pie-${granularity}-${spendSlices.length}`}
              className="flex-1 grid grid-cols-12 items-center gap-2 pt-2 min-h-0"
              data-testid="chart-pie"
            >
              <div className="col-span-6 h-[184px] sm:h-[196px] relative min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={spendSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="54%"
                      outerRadius="84%"
                      paddingAngle={spendSlices.length > 1 ? 3 : 0}
                      stroke="none"
                      isAnimationActive={true}
                      animationBegin={60}
                      animationDuration={900}
                      animationEasing="ease-out"
                    >
                      {spendSlices.map((slice, idx) => (
                        <Cell
                          key={slice.name}
                          fill={sliceColors[idx % sliceColors.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const s = payload[0].payload as (typeof spendSlices)[number];
                        return (
                          <div className="rounded-xl p-3 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                            <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                              {s.fullLabel}
                            </div>
                            <div className="mt-1 font-mono tabular-nums space-y-0.5">
                              <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                {formatMoney(s.value, currency)} ({s.pct.toFixed(1)}%)
                              </div>
                              <div className="text-[#5B616A] dark:text-[#949BA6]">
                                {formatKwh(s.kwh)} bought
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] text-[#5B616A] dark:text-[#949BA6]">Total</span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                    {formatMoney(totalSpend, currency)}
                  </span>
                </div>
              </div>

              <div className="col-span-6 space-y-2 overflow-y-auto max-h-[196px] pr-1">
                {spendSlices.map((slice, idx) => (
                  <div
                    key={slice.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sliceColors[idx % sliceColors.length] }}
                      />
                      <span className="truncate text-[#374151] dark:text-[#D1D5DB]">
                        {slice.name}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums text-right shrink-0">
                      <span className="font-semibold text-[#111315] dark:text-[#F4F5F7]">
                        {slice.pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </BezelCard>

        {/* 2. Meter Balance Over Time — Area Chart */}
        <BezelCard
          className="w-[86vw] max-w-[390px] sm:w-[390px] lg:w-[410px] shrink-0 snap-start chart-card-hover"
          innerClassName="p-4 sm:p-5 flex flex-col justify-between min-h-[285px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
                Meter Balance Over Time
              </h3>
              <p className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                Rises when you buy units, drops as you log readings
              </p>
            </div>
            <Gauge
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-sky-600 dark:text-sky-400 shrink-0 mt-0.5"
            />
          </div>

          {meterBalanceSeries.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-4 py-6 text-xs text-[#5B616A] dark:text-[#949BA6]">
              Log a purchase or meter reading to watch your prepaid kWh balance over time.
            </div>
          ) : (
            <div
              key={`balance-${meterBalanceSeries.length}`}
              className="flex-1 pt-3 min-h-0 h-[210px]"
              data-testid="chart-meter-balance"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={meterBalanceSeries}
                  margin={{ top: 8, right: 24, left: 0, bottom: 2 }}
                >
                  <defs>
                    <linearGradient id="meterBalanceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={skyStroke} stopOpacity={0.34} />
                      <stop offset="95%" stopColor={skyStroke} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="shortLabel"
                    padding={{ left: 6, right: 8 }}
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                  />
                  <YAxis
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v) => `${v}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as (typeof meterBalanceSeries)[number];
                      return (
                        <div className="rounded-xl p-3 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                          <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                            {pt.label} · {pt.entryType === 'purchase' ? 'Purchase' : 'Meter Reading'}
                          </div>
                          <div className="mt-1 font-mono tabular-nums space-y-0.5">
                            <div className="text-sky-700 dark:text-sky-400 font-semibold">
                              Balance: {formatKwh(pt.balance)}
                            </div>
                            {pt.entryType === 'purchase' ? (
                              <div className="text-emerald-700 dark:text-emerald-400">
                                +{formatKwh(pt.boughtKwh)} ({formatMoney(pt.cost, currency)})
                              </div>
                            ) : (
                              <div className="text-[#5B616A] dark:text-[#949BA6]">
                                Used: {formatKwh(pt.usedKwh)}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="balance"
                    stroke={skyStroke}
                    strokeWidth={2.4}
                    fill="url(#meterBalanceFill)"
                    dot={{ r: 3.5, fill: skyStroke, strokeWidth: 0 }}
                    activeDot={{ r: 5.5 }}
                    isAnimationActive={true}
                    animationBegin={100}
                    animationDuration={920}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </BezelCard>

        {/* 3. Bought vs Used — Grouped Bar Chart */}
        <BezelCard
          className="w-[86vw] max-w-[390px] sm:w-[390px] lg:w-[410px] shrink-0 snap-start chart-card-hover"
          innerClassName="p-4 sm:p-5 flex flex-col justify-between min-h-[285px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
                Bought vs Actual Used
              </h3>
              <p className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                Compare kWh bought against actual kWh consumed
              </p>
            </div>
            <ChartBarHorizontal
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
            />
          </div>

          {summaries.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-4 py-6 text-xs text-[#5B616A] dark:text-[#949BA6]">
              Log purchases and meter readings to compare units bought vs actual usage.
            </div>
          ) : (
            <div
              key={`bought-used-${granularity}-${summaries.length}`}
              className="flex-1 pt-3 min-h-0 h-[210px]"
              data-testid="chart-bought-used"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summaries}
                  margin={{ top: 8, right: 16, left: 0, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="shortLabel"
                    padding={{ left: 4, right: 6 }}
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                  />
                  <YAxis
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    cursor={{
                      fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(17,19,21,0.04)',
                    }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0].payload as PeriodSummary;
                      return (
                        <div className="rounded-xl p-3 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                          <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                            {row.label}
                          </div>
                          <div className="mt-1 font-mono tabular-nums space-y-0.5">
                            <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Bought: {formatKwh(row.boughtKwh)}
                            </div>
                            <div className="text-sky-700 dark:text-sky-400 font-semibold">
                              Used: {formatKwh(row.usedKwh)}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="boughtKwh"
                    name="Bought (kWh)"
                    fill={emeraldStroke}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={true}
                    animationBegin={80}
                    animationDuration={860}
                    animationEasing="ease-out"
                  />
                  <Bar
                    dataKey="usedKwh"
                    name="Used (kWh)"
                    fill={skyStroke}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={true}
                    animationBegin={180}
                    animationDuration={860}
                    animationEasing="ease-out"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </BezelCard>

        {/* 4. Cumulative Spend — Area Chart */}
        <BezelCard
          className="w-[86vw] max-w-[390px] sm:w-[390px] lg:w-[410px] shrink-0 snap-start chart-card-hover"
          innerClassName="p-4 sm:p-5 flex flex-col justify-between min-h-[285px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
                Cumulative Spend
              </h3>
              <p className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                Running total paid in {currencySymbol} over time
              </p>
            </div>
            <ChartLineUp
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
            />
          </div>

          {cumulativeSeries.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-4 py-6 text-xs text-[#5B616A] dark:text-[#949BA6]">
              Your running total area curve builds automatically as you log entries.
            </div>
          ) : (
            <div
              key={`cum-${granularity}-${cumulativeSeries.length}`}
              className="flex-1 pt-3 min-h-0 h-[210px]"
              data-testid="chart-cumulative"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={cumulativeSeries}
                  margin={{ top: 8, right: 24, left: 0, bottom: 2 }}
                >
                  <defs>
                    <linearGradient id="cumulativeSpendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={emeraldStroke} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={emeraldStroke} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="shortLabel"
                    padding={{ left: 6, right: 8 }}
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                  />
                  <YAxis
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(v) => `${currencySymbol}${v}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as (typeof cumulativeSeries)[number];
                      return (
                        <div className="rounded-xl p-3 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                          <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                            {pt.label}
                          </div>
                          <div className="mt-1 font-mono tabular-nums space-y-0.5">
                            <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Total Paid: {formatMoney(pt.cumulativeCost, currency)}
                            </div>
                            <div className="text-[#5B616A] dark:text-[#949BA6]">
                              Total Bought: {formatKwh(pt.cumulativeKwh)}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulativeCost"
                    stroke={emeraldStroke}
                    strokeWidth={2.3}
                    fill="url(#cumulativeSpendFill)"
                    dot={{ r: 3.5, fill: emeraldStroke, strokeWidth: 0 }}
                    activeDot={{ r: 5.5 }}
                    isAnimationActive={true}
                    animationBegin={120}
                    animationDuration={920}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </BezelCard>

        {/* 5. Price per kWh Trend — Line Chart */}
        <BezelCard
          className="w-[86vw] max-w-[390px] sm:w-[390px] lg:w-[410px] shrink-0 snap-start chart-card-hover"
          innerClassName="p-4 sm:p-5 flex flex-col justify-between min-h-[285px]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
                Price per kWh Trend
              </h3>
              <p className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                Spot when your effective {currencySymbol}/kWh goes up or down
              </p>
            </div>
            <TrendUp
              size={18}
              weight="light"
              aria-hidden="true"
              className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            />
          </div>

          {rateSeries.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center px-4 py-6 text-xs text-[#5B616A] dark:text-[#949BA6]">
              Track changes in your effective Rand per kWh once you log purchases.
            </div>
          ) : (
            <div
              key={`rate-${granularity}-${rateSeries.length}`}
              className="flex-1 pt-3 min-h-0 h-[210px]"
              data-testid="chart-rate"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={rateSeries}
                  margin={{ top: 8, right: 24, left: 0, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="shortLabel"
                    padding={{ left: 6, right: 8 }}
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                  />
                  <YAxis
                    tick={{ fill: axisTick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    domain={['auto', 'auto']}
                    tickFormatter={(v) => `${currencySymbol}${Number(v).toFixed(2)}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as (typeof rateSeries)[number];
                      return (
                        <div className="rounded-xl p-3 bg-white dark:bg-[#191D24] border border-black/[0.08] dark:border-white/[0.12] shadow-lg text-xs">
                          <div className="font-display font-semibold text-[#111315] dark:text-[#F4F5F7]">
                            {pt.label}
                          </div>
                          <div className="mt-1 font-mono tabular-nums space-y-0.5">
                            <div className="text-amber-700 dark:text-amber-400 font-semibold">
                              {formatMoney(pt.avgRate, currency)} / kWh
                            </div>
                            <div className="text-[#5B616A] dark:text-[#949BA6]">
                              {formatMoney(pt.periodCost, currency)} · {formatKwh(pt.periodKwh)}
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="avgRate"
                    stroke={amberStroke}
                    strokeWidth={2.4}
                    dot={{ r: 4, fill: amberStroke, strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                    isAnimationActive={true}
                    animationBegin={140}
                    animationDuration={920}
                    animationEasing="ease-out"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </BezelCard>
      </div>
    </section>
  );
});
