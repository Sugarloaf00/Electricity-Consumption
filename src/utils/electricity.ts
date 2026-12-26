import {
  CurrencyCode,
  CurrencyConfig,
  ElectricityEntry,
  EntryType,
  Granularity,
  OverviewMetrics,
  PeriodSummary,
  ReconciledEntry,
} from '../types/energy';

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  ZAR: { code: 'ZAR', symbol: 'R', label: 'South African Rand (R)' },
};

export function round2(value: number): number {
  return Math.round(Number((value * 100).toFixed(6))) / 100;
}

export function round3(value: number): number {
  return Math.round(Number((value * 1000).toFixed(6))) / 1000;
}

export function round4(value: number): number {
  return Math.round(Number((value * 10000).toFixed(6))) / 10000;
}

export function getEntryType(entry: ElectricityEntry): EntryType {
  return entry.type === 'reading' ? 'reading' : 'purchase';
}

export function calculateEffectiveRate(
  amountPaid: number,
  kwh: number
): { ratePerKwh: number | null; error: string | null } {
  if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
    return {
      ratePerKwh: null,
      error: 'Enter the amount paid in R (must be greater than 0).',
    };
  }
  if (!Number.isFinite(kwh) || kwh <= 0) {
    return {
      ratePerKwh: null,
      error: 'Enter the kWh received (must be greater than 0).',
    };
  }
  return { ratePerKwh: round4(amountPaid / kwh), error: null };
}

export function formatMoney(amount: number, currency: CurrencyCode = 'ZAR'): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.ZAR;
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}${cfg.symbol}${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatKwh(kwh: number): string {
  const safe = Number.isFinite(kwh) ? kwh : 0;
  return `${safe.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })} kWh`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatUtcIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatHumanDate(iso: string): string {
  const dt = parseIsoDateUtc(iso);
  return `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
}

function getMondayOfWeekUtc(date: Date): Date {
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(date.getTime());
  monday.setUTCDate(date.getUTCDate() + diff);
  return monday;
}

/**
 * Walks all purchases and meter readings in chronological order so:
 * - Buying units ADDS onto the current meter balance.
 * - Logging a current meter reading calculates actual kWh USED since the last balance.
 */
export function reconcileMeterTimeline(entries: ElectricityEntry[]): ReconciledEntry[] {
  if (entries.length === 0) return [];

  const sorted = [...entries].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return a.id.localeCompare(b.id);
  });

  let runningBalance: number | null = null;

  return sorted.map((entry) => {
    const entryType = getEntryType(entry);

    if (entryType === 'reading') {
      const readingVal = round3(Math.max(0, entry.meterReading ?? 0));
      const balanceBefore = runningBalance;
      const usedKwh =
        balanceBefore !== null && balanceBefore > readingVal
          ? round3(balanceBefore - readingVal)
          : 0;
      runningBalance = readingVal;

      return {
        ...entry,
        entryType: 'reading',
        kwh: usedKwh,
        cost: 0,
        meterReading: readingVal,
        boughtKwh: 0,
        usedKwh,
        balanceBefore,
        balanceAfter: readingVal,
      };
    }

    const boughtKwh = round3(Math.max(0, entry.kwh));
    const balanceBefore = runningBalance;
    const nextBalance = round3((runningBalance ?? 0) + boughtKwh);
    runningBalance = nextBalance;

    return {
      ...entry,
      entryType: 'purchase',
      boughtKwh,
      usedKwh: 0,
      balanceBefore,
      balanceAfter: nextBalance,
    };
  });
}

export function aggregateEntries(
  entries: ElectricityEntry[],
  granularity: Granularity,
  reconciled?: ReconciledEntry[]
): PeriodSummary[] {
  const timeline = reconciled ?? reconcileMeterTimeline(entries);
  if (timeline.length === 0) return [];

  const buckets = new Map<
    string,
    {
      key: string;
      label: string;
      shortLabel: string;
      startDate: string;
      endDate: string;
      entryCount: number;
      uniqueDays: Set<string>;
      boughtKwh: number;
      usedKwh: number;
      totalCost: number;
      endingBalance: number | null;
    }
  >();

  for (const entry of timeline) {
    if (!entry.date) continue;
    const dt = parseIsoDateUtc(entry.date);
    let key: string;
    let label: string;
    let shortLabel: string;
    let startDate: string;
    let endDate: string;

    if (granularity === 'daily') {
      key = entry.date;
      label = formatHumanDate(entry.date);
      shortLabel = `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
      startDate = entry.date;
      endDate = entry.date;
    } else if (granularity === 'weekly') {
      const monday = getMondayOfWeekUtc(dt);
      const sunday = new Date(monday.getTime());
      sunday.setUTCDate(monday.getUTCDate() + 6);
      startDate = formatUtcIso(monday);
      endDate = formatUtcIso(sunday);
      key = startDate;
      const startStr = `${SHORT_MONTHS[monday.getUTCMonth()]} ${monday.getUTCDate()}`;
      const endStr = `${SHORT_MONTHS[sunday.getUTCMonth()]} ${sunday.getUTCDate()}`;
      label = `${startStr} – ${endStr}, ${sunday.getUTCFullYear()}`;
      shortLabel = `${startStr}`;
    } else {
      const year = dt.getUTCFullYear();
      const monthIdx = dt.getUTCMonth();
      key = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
      label = `${SHORT_MONTHS[monthIdx]} ${year}`;
      shortLabel = `${SHORT_MONTHS[monthIdx]} '${String(year).slice(-2)}`;
      startDate = `${key}-01`;
      const lastDay = new Date(Date.UTC(year, monthIdx + 1, 0));
      endDate = formatUtcIso(lastDay);
    }

    const existing = buckets.get(key);
    if (existing) {
      existing.entryCount += 1;
      existing.uniqueDays.add(entry.date);
      existing.boughtKwh += entry.boughtKwh;
      existing.usedKwh += entry.usedKwh;
      existing.totalCost += entry.cost;
      existing.endingBalance = entry.balanceAfter;
    } else {
      buckets.set(key, {
        key,
        label,
        shortLabel,
        startDate,
        endDate,
        entryCount: 1,
        uniqueDays: new Set([entry.date]),
        boughtKwh: entry.boughtKwh,
        usedKwh: entry.usedKwh,
        totalCost: entry.cost,
        endingBalance: entry.balanceAfter,
      });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => {
      const boughtKwh = round2(b.boughtKwh);
      const usedKwh = round2(b.usedKwh);
      const totalCost = round2(b.totalCost);
      const activeDays = Math.max(1, b.uniqueDays.size);
      const avgRate = boughtKwh > 0 ? round3(totalCost / boughtKwh) : 0;
      return {
        key: b.key,
        label: b.label,
        shortLabel: b.shortLabel,
        startDate: b.startDate,
        endDate: b.endDate,
        entryCount: b.entryCount,
        activeDays,
        totalKwh: boughtKwh,
        boughtKwh,
        usedKwh,
        endingBalance: b.endingBalance !== null ? round2(b.endingBalance) : null,
        totalCost,
        avgRate,
        avgDailyKwh: round2(boughtKwh / activeDays),
        avgDailyCost: round2(totalCost / activeDays),
      };
    });
}

export function computeOverviewMetrics(
  entries: ElectricityEntry[],
  referenceIsoDate: string = getTodayIsoDate(),
  reconciled?: ReconciledEntry[]
): OverviewMetrics {
  const timeline = reconciled ?? reconcileMeterTimeline(entries);

  if (timeline.length === 0) {
    return {
      totalKwh: 0,
      totalBoughtKwh: 0,
      totalUsedKwh: 0,
      totalCost: 0,
      entryCount: 0,
      purchaseCount: 0,
      readingCount: 0,
      avgRate: 0,
      avgDailyKwh: 0,
      avgDailyUsedKwh: 0,
      avgDailyCost: 0,
      currentMeterBalance: null,
      estimatedDaysLeft: null,
      currentMonthKwh: 0,
      currentMonthCost: 0,
      previousMonthCost: 0,
      monthCostChangePct: null,
      peakDay: null,
    };
  }

  let boughtSum = 0;
  let usedSum = 0;
  let costSum = 0;
  let purchaseCount = 0;
  let readingCount = 0;
  let lastReadingDate: string | null = null;

  for (const e of timeline) {
    boughtSum += e.boughtKwh;
    usedSum += e.usedKwh;
    costSum += e.cost;
    if (e.entryType === 'reading') {
      readingCount += 1;
      lastReadingDate = e.date;
    } else {
      purchaseCount += 1;
    }
  }

  const totalBoughtKwh = round2(boughtSum);
  const totalUsedKwh = round2(usedSum);
  const totalCost = round2(costSum);
  const currentMeterBalance = round2(timeline[timeline.length - 1].balanceAfter);

  const dailySummaries = aggregateEntries(entries, 'daily', timeline);
  const activeDayCount = Math.max(1, dailySummaries.length);

  // Compute daily usage span across calendar days between first event and last reading
  let avgDailyUsedKwh = 0;
  if (totalUsedKwh > 0) {
    const firstDate = parseIsoDateUtc(timeline[0].date).getTime();
    const endDate = parseIsoDateUtc(lastReadingDate ?? timeline[timeline.length - 1].date).getTime();
    const spanDays = Math.max(1, Math.round((endDate - firstDate) / 86_400_000) || 1);
    avgDailyUsedKwh = round2(totalUsedKwh / spanDays);
  }

  const estimatedDaysLeft =
    currentMeterBalance !== null && currentMeterBalance > 0 && avgDailyUsedKwh > 0
      ? Math.max(1, Math.round(currentMeterBalance / avgDailyUsedKwh))
      : null;

  const refDate = parseIsoDateUtc(referenceIsoDate);
  const currentMonthKey = `${refDate.getUTCFullYear()}-${String(refDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const prevMonthDate = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth() - 1, 1));
  const prevMonthKey = `${prevMonthDate.getUTCFullYear()}-${String(prevMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;

  let currentMonthKwh = 0;
  let currentMonthCost = 0;
  let previousMonthCost = 0;

  for (const e of timeline) {
    if (e.date.startsWith(currentMonthKey)) {
      currentMonthKwh += e.boughtKwh;
      currentMonthCost += e.cost;
    } else if (e.date.startsWith(prevMonthKey)) {
      previousMonthCost += e.cost;
    }
  }

  currentMonthKwh = round2(currentMonthKwh);
  currentMonthCost = round2(currentMonthCost);
  previousMonthCost = round2(previousMonthCost);

  const monthCostChangePct =
    previousMonthCost > 0
      ? round2(((currentMonthCost - previousMonthCost) / previousMonthCost) * 100)
      : null;

  let peakDay: { date: string; kwh: number; cost: number } | null = null;
  for (const day of dailySummaries) {
    const dayMetricKwh = day.boughtKwh > 0 ? day.boughtKwh : day.usedKwh;
    if (!peakDay || dayMetricKwh > peakDay.kwh) {
      peakDay = { date: day.key, kwh: dayMetricKwh, cost: day.totalCost };
    }
  }

  return {
    totalKwh: totalBoughtKwh,
    totalBoughtKwh,
    totalUsedKwh,
    totalCost,
    entryCount: timeline.length,
    purchaseCount,
    readingCount,
    avgRate: totalBoughtKwh > 0 ? round3(totalCost / totalBoughtKwh) : 0,
    avgDailyKwh: round2(totalBoughtKwh / activeDayCount),
    avgDailyUsedKwh,
    avgDailyCost: round2(totalCost / activeDayCount),
    currentMeterBalance,
    estimatedDaysLeft,
    currentMonthKwh,
    currentMonthCost,
    previousMonthCost,
    monthCostChangePct,
    peakDay,
  };
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvReport(
  entries: ElectricityEntry[],
  summaries: PeriodSummary[],
  granularity: Granularity,
  currency: CurrencyCode
): string {
  const lines: string[] = [];
  const granLabel =
    granularity === 'daily' ? 'Daily' : granularity === 'weekly' ? 'Weekly' : 'Monthly';
  const timeline = reconcileMeterTimeline(entries);

  lines.push(`Electricity Overview Report (${granLabel} Summary & Detailed Log)`);
  lines.push(`Currency,${escapeCsvCell(currency)}`);
  lines.push('');
  lines.push(`${granLabel} Summary`);
  lines.push(
    'Period,Start Date,End Date,Entries,Bought kWh,Used kWh,Total Paid (R),Avg Rate (R/kWh),Ending Balance (kWh)'
  );

  for (const row of summaries) {
    lines.push(
      [
        escapeCsvCell(row.label),
        escapeCsvCell(row.startDate),
        escapeCsvCell(row.endDate),
        row.entryCount,
        row.boughtKwh.toFixed(2),
        row.usedKwh.toFixed(2),
        row.totalCost.toFixed(2),
        row.avgRate.toFixed(3),
        row.endingBalance !== null ? row.endingBalance.toFixed(2) : '',
      ].join(',')
    );
  }

  lines.push('');
  lines.push('Detailed Entries');
  lines.push('Date,Type,Amount Paid (R),Units Bought (kWh),Meter Reading (kWh),Used (kWh),Balance After (kWh),Effective Rate (R/kWh)');

  const newestFirst = [...timeline].reverse();
  for (const e of newestFirst) {
    const rate = e.boughtKwh > 0 ? round3(e.cost / e.boughtKwh) : 0;
    lines.push(
      [
        escapeCsvCell(e.date),
        escapeCsvCell(e.entryType === 'reading' ? 'Meter Reading' : 'Purchase'),
        e.cost.toFixed(2),
        e.boughtKwh.toFixed(2),
        e.meterReading !== undefined ? e.meterReading.toFixed(2) : '',
        e.usedKwh.toFixed(2),
        e.balanceAfter.toFixed(2),
        e.entryType === 'purchase' ? rate.toFixed(3) : '',
      ].join(',')
    );
  }

  return lines.join('\n');
}

export function getAvailableMonths(entries: ElectricityEntry[]): Array<{
  key: string;
  label: string;
  count: number;
}> {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!e.date || e.date.length < 7) continue;
    const monthKey = e.date.slice(0, 7);
    counts.set(monthKey, (counts.get(monthKey) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[0].localeCompare(a[0])) // newest month first
    .map(([key, count]) => {
      const [y, m] = key.split('-').map(Number);
      const label = `${SHORT_MONTHS[(m || 1) - 1]} ${y || 2026}`;
      return { key, label, count };
    });
}

export function filterEntriesByReportRange(
  entries: ElectricityEntry[],
  options: {
    mode: 'all' | 'months' | 'custom';
    selectedMonths?: string[];
    startDate?: string;
    endDate?: string;
  }
): ElectricityEntry[] {
  if (options.mode === 'all') {
    return entries;
  }

  if (options.mode === 'months') {
    const set = new Set(options.selectedMonths ?? []);
    if (set.size === 0) return [];
    return entries.filter((e) => set.has(e.date.slice(0, 7)));
  }

  const start = options.startDate?.trim() || '';
  const end = options.endDate?.trim() || '';
  return entries.filter((e) => {
    if (start && e.date < start) return false;
    if (end && e.date > end) return false;
    return true;
  });
}

export interface SpendShareSlice {
  name: string;
  fullLabel: string;
  value: number;
  kwh: number;
  pct: number;
}

export interface CumulativePoint {
  key: string;
  label: string;
  shortLabel: string;
  cumulativeCost: number;
  cumulativeKwh: number;
  avgRate: number;
  periodCost: number;
  periodKwh: number;
  boughtKwh: number;
  usedKwh: number;
}

export interface MeterBalancePoint {
  key: string;
  label: string;
  shortLabel: string;
  balance: number;
  entryType: EntryType;
  boughtKwh: number;
  usedKwh: number;
  cost: number;
}

export function buildSpendShareSlices(
  summaries: PeriodSummary[],
  maxSlices = 5
): SpendShareSlice[] {
  const valid = summaries.filter((s) => s.totalCost > 0);
  if (valid.length === 0) return [];

  const totalCost = valid.reduce((sum, s) => sum + s.totalCost, 0);
  if (totalCost <= 0) return [];

  const sorted = [...valid].sort((a, b) => b.totalCost - a.totalCost);
  const limit = Math.max(2, maxSlices);

  if (sorted.length <= limit) {
    return sorted.map((s) => ({
      name: s.shortLabel,
      fullLabel: s.label,
      value: round2(s.totalCost),
      kwh: round2(s.boughtKwh),
      pct: round2((s.totalCost / totalCost) * 100),
    }));
  }

  const head = sorted.slice(0, limit - 1);
  const tail = sorted.slice(limit - 1);
  const otherCost = round2(tail.reduce((sum, s) => sum + s.totalCost, 0));
  const otherKwh = round2(tail.reduce((sum, s) => sum + s.boughtKwh, 0));

  return [
    ...head.map((s) => ({
      name: s.shortLabel,
      fullLabel: s.label,
      value: round2(s.totalCost),
      kwh: round2(s.boughtKwh),
      pct: round2((s.totalCost / totalCost) * 100),
    })),
    {
      name: `Other (${tail.length})`,
      fullLabel: `${tail.length} other periods`,
      value: otherCost,
      kwh: otherKwh,
      pct: round2((otherCost / totalCost) * 100),
    },
  ];
}

export function buildCumulativeSeries(summaries: PeriodSummary[]): CumulativePoint[] {
  let runningCost = 0;
  let runningKwh = 0;

  return summaries.map((s) => {
    runningCost = round2(runningCost + s.totalCost);
    runningKwh = round2(runningKwh + s.boughtKwh);
    return {
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
      cumulativeCost: runningCost,
      cumulativeKwh: runningKwh,
      avgRate: s.avgRate,
      periodCost: s.totalCost,
      periodKwh: s.boughtKwh,
      boughtKwh: s.boughtKwh,
      usedKwh: s.usedKwh,
    };
  });
}

export function buildMeterBalanceSeries(
  entries: ElectricityEntry[],
  reconciled?: ReconciledEntry[]
): MeterBalancePoint[] {
  const timeline = reconciled ?? reconcileMeterTimeline(entries);
  return timeline.map((item) => {
    const dt = parseIsoDateUtc(item.date);
    return {
      key: item.id,
      label: formatHumanDate(item.date),
      shortLabel: `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`,
      balance: round2(item.balanceAfter),
      entryType: item.entryType,
      boughtKwh: round2(item.boughtKwh),
      usedKwh: round2(item.usedKwh),
      cost: round2(item.cost),
    };
  });
}

export function buildTopSpendPeriods(
  summaries: PeriodSummary[],
  maxBars = 6
): PeriodSummary[] {
  return [...summaries]
    .filter((s) => s.totalCost > 0)
    .sort((a, b) => b.totalCost - a.totalCost)
    .slice(0, Math.max(1, maxBars));
}
