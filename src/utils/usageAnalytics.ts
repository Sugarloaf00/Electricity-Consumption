import { ElectricityEntry, EntryType, Granularity } from '../types/energy';
import {
  formatHumanDate,
  getEntryType,
  getTodayIsoDate,
  reconcileMeterTimeline,
  round2,
  round3,
  round4,
} from './electricity';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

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

export function addDaysUtc(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatUtcIso(dt);
}

export function diffDaysUtc(startIso: string, endIso: string): number {
  const start = parseIsoDateUtc(startIso).getTime();
  const end = parseIsoDateUtc(endIso).getTime();
  return Math.round((end - start) / 86_400_000);
}

export function formatShortDate(iso: string): string {
  const dt = parseIsoDateUtc(iso);
  return `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

function getMondayOfWeekUtc(date: Date): Date {
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(date.getTime());
  monday.setUTCDate(date.getUTCDate() + diff);
  return monday;
}

function sortEntriesChronologically(entries: ElectricityEntry[]): ElectricityEntry[] {
  return [...entries].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return a.id.localeCompare(b.id);
  });
}

export interface UsageInterval {
  startDate: string;
  endDate: string;
  startReading: number;
  endReading: number;
  purchasesBetweenKwh: number;
  /** Elapsed calendar days between readings (0 for same-day readings) */
  spanDays: number;
  /** Number of day buckets usage is spread over (>= 1 for valid intervals) */
  coveredDays: number;
  /** Null when balance increased without a logged purchase */
  usedKwh: number | null;
  /** Evenly spread daily kWh estimate; null when missing purchase */
  dailyAvgKwh: number | null;
  /** Effective purchase-derived R/kWh applied to this interval; null if no purchases logged */
  ratePerKwh: number | null;
  /** Estimated rand value of usage; null if missing purchase or no purchases logged */
  estimatedValueRand: number | null;
  /** True when endReading > startReading + purchasesBetweenKwh */
  missingPurchase: boolean;
  /** Minimum unlogged kWh implied by the unexpected meter increase */
  unloggedKwhMin: number;
}

export interface DailyUsageBucket {
  date: string;
  shortLabel: string;
  fullLabel: string;
  usedKwh: number;
  /** Estimated value in Rand derived solely from user's purchases; null if no purchases exist */
  estimatedValueRand: number | null;
  /** True whenever daily value comes from spreading a multi-day reading span (always labeled estimate) */
  isEstimated: boolean;
  /** Longest reading interval span contributing to this day */
  intervalSpanDays: number;
}

export interface UsageCalculationResult {
  intervals: UsageInterval[];
  validIntervals: UsageInterval[];
  missingPurchaseIntervals: UsageInterval[];
  dailyUsage: DailyUsageBucket[];
  totalMeasuredUsedKwh: number;
  totalEstimatedValueRand: number | null;
  overallWeightedRate: number | null;
  hasPricing: boolean;
  readingCount: number;
}

/**
 * Calculates actual electricity usage strictly between consecutive meter readings.
 * - Purchases between two readings are added to the expected balance before subtracting the next reading.
 * - If balance rises above expected (missing purchase), the interval is flagged and skipped from usage totals.
 * - Valid interval usage is spread evenly across calendar days (startDate+1..endDate, or endDate for same-day readings).
 * - Rand value is derived strictly from the user's own purchases using a running meter-pool weighted cost (no hardcoded tariffs).
 */
export function calculateReadingUsage(entries: ElectricityEntry[]): UsageCalculationResult {
  if (entries.length === 0) {
    return {
      intervals: [],
      validIntervals: [],
      missingPurchaseIntervals: [],
      dailyUsage: [],
      totalMeasuredUsedKwh: 0,
      totalEstimatedValueRand: null,
      overallWeightedRate: null,
      hasPricing: false,
      readingCount: 0,
    };
  }

  const sorted = sortEntriesChronologically(entries);

  let totalBoughtKwh = 0;
  let totalBoughtCost = 0;
  let readingCount = 0;

  for (const e of sorted) {
    if (getEntryType(e) === 'purchase') {
      const kwh = Math.max(0, Number(e.kwh) || 0);
      const cost = Math.max(0, Number(e.cost) || 0);
      if (kwh > 0) {
        totalBoughtKwh += kwh;
        totalBoughtCost += cost;
      }
    } else {
      readingCount += 1;
    }
  }

  const overallWeightedRate =
    totalBoughtKwh > 0 ? round4(totalBoughtCost / totalBoughtKwh) : null;
  const hasPricing = overallWeightedRate !== null;

  // Running inventory pool tracks user's own purchase cost per kWh on the meter
  let poolKwh = 0;
  let poolCost = 0;
  let lastKnownRate: number | null = overallWeightedRate;

  let lastReading: { date: string; reading: number } | null = null;
  let purchasesBetweenKwh = 0;

  const intervals: UsageInterval[] = [];
  const dailyMap = new Map<
    string,
    {
      usedKwh: number;
      estimatedValueRand: number | null;
      maxSpanDays: number;
    }
  >();

  for (const entry of sorted) {
    const entryType = getEntryType(entry);

    if (entryType === 'purchase') {
      const boughtKwh = round3(Math.max(0, Number(entry.kwh) || 0));
      const cost = round2(Math.max(0, Number(entry.cost) || 0));

      if (lastReading !== null) {
        purchasesBetweenKwh = round3(purchasesBetweenKwh + boughtKwh);
      }

      if (boughtKwh > 0) {
        poolKwh = round3(poolKwh + boughtKwh);
        poolCost += cost;
        if (poolKwh > 0) {
          lastKnownRate = poolCost / poolKwh;
        }
      }
      continue;
    }

    // Meter reading
    const readingVal = round3(Math.max(0, Number(entry.meterReading) || 0));

    if (lastReading === null) {
      // First meter reading establishes baseline; usage prior to first reading is unknown
      if (poolKwh === 0 && lastKnownRate !== null && readingVal > 0) {
        poolKwh = readingVal;
        poolCost = readingVal * lastKnownRate;
      }
      lastReading = { date: entry.date, reading: readingVal };
      purchasesBetweenKwh = 0;
      continue;
    }

    const expectedBalance = round3(lastReading.reading + purchasesBetweenKwh);
    const rawUsed = round3(expectedBalance - readingVal);
    const spanDays = Math.max(0, diffDaysUtc(lastReading.date, entry.date));

    if (rawUsed < -0.001) {
      // Meter balance increased more than logged purchases -> unlogged / missing purchase
      intervals.push({
        startDate: lastReading.date,
        endDate: entry.date,
        startReading: lastReading.reading,
        endReading: readingVal,
        purchasesBetweenKwh: round2(purchasesBetweenKwh),
        spanDays,
        coveredDays: Math.max(1, spanDays),
        usedKwh: null,
        dailyAvgKwh: null,
        ratePerKwh: null,
        estimatedValueRand: null,
        missingPurchase: true,
        unloggedKwhMin: round2(Math.abs(rawUsed)),
      });

      // Re-anchor pool to the observed reading using user's known purchase rate
      if (lastKnownRate !== null) {
        poolKwh = readingVal;
        poolCost = readingVal * lastKnownRate;
      }
    } else {
      const usedKwh = round3(Math.max(0, rawUsed));
      const activeRate =
        poolKwh > 0 && poolCost > 0
          ? poolCost / poolKwh
          : lastKnownRate;
      const roundedRate = activeRate !== null ? round4(activeRate) : null;
      const estimatedValueRand =
        activeRate !== null ? round2(usedKwh * activeRate) : null;

      // Update pool to remaining units on meter at the current unit rate
      if (activeRate !== null) {
        poolKwh = readingVal;
        poolCost = readingVal * activeRate;
      }

      const coveredDates: string[] = [];
      if (spanDays === 0) {
        coveredDates.push(entry.date);
      } else {
        for (let i = 1; i <= spanDays; i++) {
          coveredDates.push(addDaysUtc(lastReading.date, i));
        }
      }

      const coveredDays = coveredDates.length;
      const perDayKwh = usedKwh / coveredDays;
      const perDayRand =
        activeRate !== null ? perDayKwh * activeRate : null;

      intervals.push({
        startDate: lastReading.date,
        endDate: entry.date,
        startReading: lastReading.reading,
        endReading: readingVal,
        purchasesBetweenKwh: round2(purchasesBetweenKwh),
        spanDays,
        coveredDays,
        usedKwh: round2(usedKwh),
        dailyAvgKwh: round2(perDayKwh),
        ratePerKwh: roundedRate,
        estimatedValueRand,
        missingPurchase: false,
        unloggedKwhMin: 0,
      });

      for (const iso of coveredDates) {
        const prev = dailyMap.get(iso);
        if (prev) {
          prev.usedKwh += perDayKwh;
          if (perDayRand !== null) {
            prev.estimatedValueRand = (prev.estimatedValueRand ?? 0) + perDayRand;
          }
          prev.maxSpanDays = Math.max(prev.maxSpanDays, coveredDays);
        } else {
          dailyMap.set(iso, {
            usedKwh: perDayKwh,
            estimatedValueRand: perDayRand,
            maxSpanDays: coveredDays,
          });
        }
      }
    }

    lastReading = { date: entry.date, reading: readingVal };
    purchasesBetweenKwh = 0;
  }

  const dailyUsage: DailyUsageBucket[] = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, data]) => ({
      date,
      shortLabel: formatShortDate(date),
      fullLabel: formatHumanDate(date),
      usedKwh: round2(data.usedKwh),
      estimatedValueRand:
        data.estimatedValueRand !== null ? round2(data.estimatedValueRand) : null,
      isEstimated: true,
      intervalSpanDays: data.maxSpanDays,
    }));

  const validIntervals = intervals.filter((i) => !i.missingPurchase);
  const missingPurchaseIntervals = intervals.filter((i) => i.missingPurchase);

  const totalMeasuredUsedKwh = round2(
    validIntervals.reduce((sum, item) => sum + (item.usedKwh ?? 0), 0)
  );
  const totalEstimatedValueRand = hasPricing
    ? round2(
        validIntervals.reduce((sum, item) => sum + (item.estimatedValueRand ?? 0), 0)
      )
    : null;

  return {
    intervals,
    validIntervals,
    missingPurchaseIntervals,
    dailyUsage,
    totalMeasuredUsedKwh,
    totalEstimatedValueRand,
    overallWeightedRate,
    hasPricing,
    readingCount,
  };
}

export interface UsagePeriodPoint {
  key: string;
  label: string;
  shortLabel: string;
  usedKwh: number;
  estimatedValueRand: number | null;
  daysCovered: number;
  isEstimated: boolean;
  maxIntervalSpanDays: number;
}

/**
 * Chart 1 data: How much do I use per day, week, or month, in kWh and in rand?
 */
export function buildUsagePeriodSeries(
  usage: UsageCalculationResult,
  granularity: Granularity
): UsagePeriodPoint[] {
  if (usage.dailyUsage.length === 0) return [];

  if (granularity === 'daily') {
    return usage.dailyUsage.map((day) => ({
      key: day.date,
      label: day.fullLabel,
      shortLabel: day.shortLabel,
      usedKwh: day.usedKwh,
      estimatedValueRand: day.estimatedValueRand,
      daysCovered: 1,
      isEstimated: true,
      maxIntervalSpanDays: day.intervalSpanDays,
    }));
  }

  const buckets = new Map<
    string,
    {
      key: string;
      label: string;
      shortLabel: string;
      usedKwh: number;
      estimatedValueRand: number | null;
      daysCovered: number;
      maxIntervalSpanDays: number;
    }
  >();

  for (const day of usage.dailyUsage) {
    const dt = parseIsoDateUtc(day.date);
    let key: string;
    let label: string;
    let shortLabel: string;

    if (granularity === 'weekly') {
      const monday = getMondayOfWeekUtc(dt);
      const sunday = new Date(monday.getTime());
      sunday.setUTCDate(monday.getUTCDate() + 6);
      key = formatUtcIso(monday);
      const startStr = `${SHORT_MONTHS[monday.getUTCMonth()]} ${monday.getUTCDate()}`;
      const endStr = `${SHORT_MONTHS[sunday.getUTCMonth()]} ${sunday.getUTCDate()}`;
      label = `${startStr} – ${endStr}, ${sunday.getUTCFullYear()}`;
      shortLabel = startStr;
    } else {
      const year = dt.getUTCFullYear();
      const monthIdx = dt.getUTCMonth();
      key = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
      label = `${SHORT_MONTHS[monthIdx]} ${year}`;
      shortLabel = `${SHORT_MONTHS[monthIdx]} '${String(year).slice(-2)}`;
    }

    const existing = buckets.get(key);
    if (existing) {
      existing.usedKwh += day.usedKwh;
      if (day.estimatedValueRand !== null) {
        existing.estimatedValueRand =
          (existing.estimatedValueRand ?? 0) + day.estimatedValueRand;
      }
      existing.daysCovered += 1;
      existing.maxIntervalSpanDays = Math.max(
        existing.maxIntervalSpanDays,
        day.intervalSpanDays
      );
    } else {
      buckets.set(key, {
        key,
        label,
        shortLabel,
        usedKwh: day.usedKwh,
        estimatedValueRand: day.estimatedValueRand,
        daysCovered: 1,
        maxIntervalSpanDays: day.intervalSpanDays,
      });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => ({
      key: b.key,
      label: b.label,
      shortLabel: b.shortLabel,
      usedKwh: round2(b.usedKwh),
      estimatedValueRand:
        b.estimatedValueRand !== null ? round2(b.estimatedValueRand) : null,
      daysCovered: b.daysCovered,
      isEstimated: true,
      maxIntervalSpanDays: b.maxIntervalSpanDays,
    }));
}

export interface BalanceRunwayPoint {
  key: string;
  date: string;
  shortLabel: string;
  fullLabel: string;
  /** Recorded meter balance in kWh (solid series); null for projected points */
  actualBalance: number | null;
  /** Projected balance in kWh (dashed series); populated on last recorded point + forecast points */
  projectedBalance: number | null;
  kind: EntryType | 'forecast';
  boughtKwh: number;
  usedKwh: number;
  cost: number;
}

export interface BalanceRunwayForecast {
  points: BalanceRunwayPoint[];
  /** Latest reconciled meter balance (kWh) as of lastEventDate */
  lastRecordedBalanceKwh: number | null;
  lastEventDate: string | null;
  /** Estimated balance on referenceDate accounting for elapsed days since lastEventDate */
  estimatedCurrentBalanceKwh: number | null;
  /** Recent daily burn rate (kWh/day) calculated from valid reading intervals */
  dailyBurnRateKwh: number | null;
  /** Projected ISO date when balance reaches 0 kWh */
  projectedRunOutDate: string | null;
  /** Days remaining from lastEventDate until run-out */
  daysLeftFromLastEvent: number | null;
  /** Days remaining from referenceDate until run-out (0 if already past run-out date) */
  daysLeftFromToday: number | null;
  /** True when referenceDate is later than lastEventDate */
  isAdjustedForToday: boolean;
}

/**
 * Chart 2 data: How many units are left, and on what date will they run out?
 */
export function buildBalanceRunwayForecast(
  entries: ElectricityEntry[],
  usage: UsageCalculationResult,
  referenceIsoDate: string = getTodayIsoDate()
): BalanceRunwayForecast {
  const timeline = reconcileMeterTimeline(entries);

  if (timeline.length === 0) {
    return {
      points: [],
      lastRecordedBalanceKwh: null,
      lastEventDate: null,
      estimatedCurrentBalanceKwh: null,
      dailyBurnRateKwh: null,
      projectedRunOutDate: null,
      daysLeftFromLastEvent: null,
      daysLeftFromToday: null,
      isAdjustedForToday: false,
    };
  }

  const points: BalanceRunwayPoint[] = timeline.map((item) => ({
    key: item.id,
    date: item.date,
    shortLabel: formatShortDate(item.date),
    fullLabel: formatHumanDate(item.date),
    actualBalance: round2(item.balanceAfter),
    projectedBalance: null,
    kind: item.entryType,
    boughtKwh: round2(item.boughtKwh),
    usedKwh: round2(item.usedKwh),
    cost: round2(item.cost),
  }));

  const last = timeline[timeline.length - 1];
  const lastRecordedBalanceKwh = round2(last.balanceAfter);
  const lastEventDate = last.date;

  // Compute recent daily burn rate using up to the last 30 measured days
  let dailyBurnRateKwh: number | null = null;
  if (usage.dailyUsage.length > 0) {
    const latestMeasuredDate = usage.dailyUsage[usage.dailyUsage.length - 1].date;
    const cutoffDate = addDaysUtc(latestMeasuredDate, -30);
    const recentDays = usage.dailyUsage.filter((d) => d.date > cutoffDate);
    const windowDays = recentDays.length > 0 ? recentDays : usage.dailyUsage;
    const sumKwh = windowDays.reduce((sum, d) => sum + d.usedKwh, 0);
    const avg = sumKwh / windowDays.length;
    if (avg > 0.001) {
      dailyBurnRateKwh = round2(avg);
    }
  }

  let daysLeftFromLastEvent: number | null = null;
  let projectedRunOutDate: string | null = null;
  let estimatedCurrentBalanceKwh: number | null = lastRecordedBalanceKwh;
  let daysLeftFromToday: number | null = null;
  let isAdjustedForToday = false;

  if (dailyBurnRateKwh !== null && dailyBurnRateKwh > 0 && lastRecordedBalanceKwh > 0) {
    const exactDays = lastRecordedBalanceKwh / dailyBurnRateKwh;
    daysLeftFromLastEvent = Math.max(1, Math.round(exactDays));
    projectedRunOutDate = addDaysUtc(lastEventDate, daysLeftFromLastEvent);

    const elapsedDays = diffDaysUtc(lastEventDate, referenceIsoDate);
    if (elapsedDays > 0) {
      isAdjustedForToday = true;
      estimatedCurrentBalanceKwh = round2(
        Math.max(0, lastRecordedBalanceKwh - elapsedDays * dailyBurnRateKwh)
      );
      daysLeftFromToday = Math.max(0, diffDaysUtc(referenceIsoDate, projectedRunOutDate));
    } else {
      estimatedCurrentBalanceKwh = lastRecordedBalanceKwh;
      daysLeftFromToday = daysLeftFromLastEvent;
    }

    // Bridge last recorded point into projected dashed line
    points[points.length - 1] = {
      ...points[points.length - 1],
      projectedBalance: lastRecordedBalanceKwh,
    };

    // If today falls strictly between lastEventDate and projectedRunOutDate, plot an intermediate Today estimate
    if (
      isAdjustedForToday &&
      referenceIsoDate < projectedRunOutDate &&
      estimatedCurrentBalanceKwh > 0
    ) {
      points.push({
        key: 'forecast-today',
        date: referenceIsoDate,
        shortLabel: `Today`,
        fullLabel: `${formatHumanDate(referenceIsoDate)} (Today · Est.)`,
        actualBalance: null,
        projectedBalance: estimatedCurrentBalanceKwh,
        kind: 'forecast',
        boughtKwh: 0,
        usedKwh: 0,
        cost: 0,
      });
    }

    points.push({
      key: 'forecast-runout',
      date: projectedRunOutDate,
      shortLabel: formatShortDate(projectedRunOutDate),
      fullLabel: `${formatHumanDate(projectedRunOutDate)} (Est. Run-Out)`,
      actualBalance: null,
      projectedBalance: 0,
      kind: 'forecast',
      boughtKwh: 0,
      usedKwh: 0,
      cost: 0,
    });
  } else if (lastRecordedBalanceKwh === 0) {
    daysLeftFromLastEvent = 0;
    daysLeftFromToday = 0;
    projectedRunOutDate = lastEventDate;
  }

  return {
    points,
    lastRecordedBalanceKwh,
    lastEventDate,
    estimatedCurrentBalanceKwh,
    dailyBurnRateKwh,
    projectedRunOutDate,
    daysLeftFromLastEvent,
    daysLeftFromToday,
    isAdjustedForToday,
  };
}

export interface MonthlySpendVsUsagePoint {
  monthKey: string;
  label: string;
  shortLabel: string;
  paidRand: number;
  boughtKwh: number;
  usedKwh: number;
  /** Estimated rand value of electricity used in this month (derived from user's own purchases) */
  usedValueRand: number;
  hasUsageData: boolean;
  /** paidRand - usedValueRand: positive means net credit built on meter, negative means credit drawn down */
  netCreditDiffRand: number;
}

/**
 * Chart 3 data: What did I pay each month compared with the value of what I used?
 */
export function buildMonthlyPaidVsUsedSeries(
  entries: ElectricityEntry[],
  usage: UsageCalculationResult
): MonthlySpendVsUsagePoint[] {
  const monthMap = new Map<
    string,
    {
      paidRand: number;
      boughtKwh: number;
      usedKwh: number;
      usedValueRand: number;
      hasUsageData: boolean;
    }
  >();

  const ensureMonth = (monthKey: string) => {
    let bucket = monthMap.get(monthKey);
    if (!bucket) {
      bucket = {
        paidRand: 0,
        boughtKwh: 0,
        usedKwh: 0,
        usedValueRand: 0,
        hasUsageData: false,
      };
      monthMap.set(monthKey, bucket);
    }
    return bucket;
  };

  for (const e of entries) {
    if (!e.date || e.date.length < 7) continue;
    if (getEntryType(e) === 'purchase') {
      const bucket = ensureMonth(e.date.slice(0, 7));
      bucket.paidRand += Math.max(0, Number(e.cost) || 0);
      bucket.boughtKwh += Math.max(0, Number(e.kwh) || 0);
    }
  }

  for (const day of usage.dailyUsage) {
    const bucket = ensureMonth(day.date.slice(0, 7));
    bucket.usedKwh += day.usedKwh;
    bucket.hasUsageData = true;
    if (day.estimatedValueRand !== null) {
      bucket.usedValueRand += day.estimatedValueRand;
    }
  }

  return Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([monthKey, b]) => {
      const [y, m] = monthKey.split('-').map(Number);
      const monthIdx = (m || 1) - 1;
      const year = y || 2026;
      const paidRand = round2(b.paidRand);
      const usedValueRand = round2(b.usedValueRand);
      return {
        monthKey,
        label: `${SHORT_MONTHS[monthIdx]} ${year}`,
        shortLabel: `${SHORT_MONTHS[monthIdx]} '${String(year).slice(-2)}`,
        paidRand,
        boughtKwh: round2(b.boughtKwh),
        usedKwh: round2(b.usedKwh),
        usedValueRand,
        hasUsageData: b.hasUsageData,
        netCreditDiffRand: round2(paidRand - usedValueRand),
      };
    });
}

export interface PurchaseUnitPricePoint {
  id: string;
  index: number;
  date: string;
  shortLabel: string;
  fullLabel: string;
  cost: number;
  kwh: number;
  ratePerKwh: number;
  diffFromAvg: number;
}

export interface PurchasePriceSummary {
  points: PurchaseUnitPricePoint[];
  weightedAvgRate: number | null;
  minRate: number | null;
  maxRate: number | null;
  latestRate: number | null;
}

/**
 * Chart 4 data: What did each purchase cost me per kWh?
 */
export function buildPurchaseUnitPriceSeries(
  entries: ElectricityEntry[]
): PurchasePriceSummary {
  const purchases = sortEntriesChronologically(entries).filter(
    (e) => getEntryType(e) === 'purchase' && e.kwh > 0 && e.cost >= 0
  );

  if (purchases.length === 0) {
    return {
      points: [],
      weightedAvgRate: null,
      minRate: null,
      maxRate: null,
      latestRate: null,
    };
  }

  const totalCost = purchases.reduce((sum, p) => sum + p.cost, 0);
  const totalKwh = purchases.reduce((sum, p) => sum + p.kwh, 0);
  const weightedAvgRate = totalKwh > 0 ? round3(totalCost / totalKwh) : null;

  const sameDayCounts = new Map<string, number>();
  const points: PurchaseUnitPricePoint[] = purchases.map((p, idx) => {
    const count = (sameDayCounts.get(p.date) ?? 0) + 1;
    sameDayCounts.set(p.date, count);
    const ratePerKwh = round3(p.cost / p.kwh);
    const baseShort = formatShortDate(p.date);
    return {
      id: p.id,
      index: idx + 1,
      date: p.date,
      shortLabel: count > 1 ? `${baseShort} (#${count})` : baseShort,
      fullLabel:
        count > 1 ? `${formatHumanDate(p.date)} · Purchase #${count}` : formatHumanDate(p.date),
      cost: round2(p.cost),
      kwh: round2(p.kwh),
      ratePerKwh,
      diffFromAvg: weightedAvgRate !== null ? round3(ratePerKwh - weightedAvgRate) : 0,
    };
  });

  const rates = points.map((pt) => pt.ratePerKwh);
  return {
    points,
    weightedAvgRate,
    minRate: Math.min(...rates),
    maxRate: Math.max(...rates),
    latestRate: points[points.length - 1].ratePerKwh,
  };
}
