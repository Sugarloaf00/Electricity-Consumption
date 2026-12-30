import test from 'node:test';
import assert from 'node:assert/strict';
import { ElectricityEntry } from '../types/energy';
import {
  buildBalanceRunwayForecast,
  buildMonthlyPaidVsUsedSeries,
  buildPurchaseUnitPriceSeries,
  buildUsagePeriodSeries,
  calculateReadingUsage,
} from './usageAnalytics';

function makeReading(
  id: string,
  date: string,
  meterReading: number,
  createdAt = `${date}T08:00:00Z`
): ElectricityEntry {
  return {
    id,
    type: 'reading',
    date,
    kwh: 0,
    cost: 0,
    meterReading,
    createdAt,
    updatedAt: createdAt,
  };
}

function makePurchase(
  id: string,
  date: string,
  kwh: number,
  cost: number,
  createdAt = `${date}T09:00:00Z`
): ElectricityEntry {
  return {
    id,
    type: 'purchase',
    date,
    kwh,
    cost,
    createdAt,
    updatedAt: createdAt,
  };
}

test('spreads usage evenly across calendar days between readings and labels daily values as estimates', () => {
  const entries: ElectricityEntry[] = [
    makePurchase('p1', '2026-12-01', 100, 450, '2026-12-01T07:00:00Z'), // R4.50/kWh
    makeReading('r1', '2026-12-01', 100, '2026-12-01T08:00:00Z'),
    makeReading('r2', '2026-12-05', 80, '2026-12-05T08:00:00Z'), // 20 kWh over 4 days = 5 kWh/day
  ];

  const usage = calculateReadingUsage(entries);
  assert.equal(usage.validIntervals.length, 1);
  assert.equal(usage.totalMeasuredUsedKwh, 20);
  assert.equal(usage.totalEstimatedValueRand, 90);
  assert.equal(usage.dailyUsage.length, 4);

  assert.deepEqual(
    usage.dailyUsage.map((d) => d.date),
    ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']
  );

  for (const day of usage.dailyUsage) {
    assert.equal(day.usedKwh, 5);
    assert.equal(day.estimatedValueRand, 22.5);
    assert.equal(day.isEstimated, true);
    assert.equal(day.intervalSpanDays, 4);
  }
});

test('handles same-day entries: two readings on same day, reading+purchase, and purchase+reading', () => {
  // 1) Two readings on Dec 20 (50 -> 46 = 4 kWh), followed by reading on Dec 22 (38 = 8 kWh over 2 days)
  const sameDayReadings: ElectricityEntry[] = [
    makePurchase('p0', '2026-12-19', 50, 200, '2026-12-19T08:00:00Z'), // R4.00/kWh
    makeReading('r1', '2026-12-20', 50, '2026-12-20T08:00:00Z'),
    makeReading('r2', '2026-12-20', 46, '2026-12-20T20:00:00Z'),
    makeReading('r3', '2026-12-22', 38, '2026-12-22T20:00:00Z'),
  ];

  const res1 = calculateReadingUsage(sameDayReadings);
  assert.equal(res1.validIntervals.length, 2);
  assert.equal(res1.totalMeasuredUsedKwh, 12);
  assert.deepEqual(
    res1.dailyUsage.map((d) => ({ date: d.date, kwh: d.usedKwh, rand: d.estimatedValueRand })),
    [
      { date: '2026-12-20', kwh: 4, rand: 16 },
      { date: '2026-12-21', kwh: 4, rand: 16 },
      { date: '2026-12-22', kwh: 4, rand: 16 },
    ]
  );

  // 2) Reading at 08:00 (10 kWh), purchase at 09:00 (+32 kWh for R150) on same day, then reading 2 days later (30 kWh)
  const sameDayReadThenBuy: ElectricityEntry[] = [
    makeReading('r1', '2026-12-20', 10, '2026-12-20T08:00:00Z'),
    makePurchase('p1', '2026-12-20', 32, 150, '2026-12-20T09:00:00Z'),
    makeReading('r2', '2026-12-22', 30, '2026-12-22T09:00:00Z'), // (10 + 32) - 30 = 12 kWh over 2 days
  ];

  const res2 = calculateReadingUsage(sameDayReadThenBuy);
  assert.equal(res2.validIntervals.length, 1);
  assert.equal(res2.validIntervals[0].purchasesBetweenKwh, 32);
  assert.equal(res2.totalMeasuredUsedKwh, 12);
  assert.equal(res2.dailyUsage.length, 2);
  assert.equal(res2.dailyUsage[0].usedKwh, 6);
  assert.equal(res2.dailyUsage[1].usedKwh, 6);

  // 3) Purchase at 08:00 (+32 kWh) BEFORE reading at 18:00 (34 kWh) on Dec 20, following reading on Dec 18 (10 kWh)
  const sameDayBuyThenRead: ElectricityEntry[] = [
    makeReading('r1', '2026-12-18', 10, '2026-12-18T18:00:00Z'),
    makePurchase('p1', '2026-12-20', 32, 160, '2026-12-20T08:00:00Z'),
    makeReading('r2', '2026-12-20', 34, '2026-12-20T18:00:00Z'), // (10 + 32) - 34 = 8 kWh over 2 days
  ];

  const res3 = calculateReadingUsage(sameDayBuyThenRead);
  assert.equal(res3.validIntervals.length, 1);
  assert.equal(res3.totalMeasuredUsedKwh, 8);
  assert.deepEqual(
    res3.dailyUsage.map((d) => ({ date: d.date, kwh: d.usedKwh })),
    [
      { date: '2026-12-19', kwh: 4 },
      { date: '2026-12-20', kwh: 4 },
    ]
  );
});

test('handles a purchase between two readings accurately in kWh and user-derived rand', () => {
  const entries: ElectricityEntry[] = [
    makeReading('r1', '2026-12-20', 20, '2026-12-20T08:00:00Z'),
    makePurchase('p1', '2026-12-21', 32, 150, '2026-12-21T10:00:00Z'), // R4.6875/kWh
    makeReading('r2', '2026-12-24', 34, '2026-12-24T08:00:00Z'), // 20 + 32 - 34 = 18 kWh over 4 days
  ];

  const usage = calculateReadingUsage(entries);
  assert.equal(usage.validIntervals.length, 1);
  assert.equal(usage.missingPurchaseIntervals.length, 0);
  assert.equal(usage.validIntervals[0].usedKwh, 18);
  assert.equal(usage.validIntervals[0].dailyAvgKwh, 4.5);
  assert.equal(usage.validIntervals[0].ratePerKwh, 4.6875);
  assert.equal(usage.validIntervals[0].estimatedValueRand, 84.38);

  assert.equal(usage.dailyUsage.length, 4);
  for (const d of usage.dailyUsage) {
    assert.equal(d.usedKwh, 4.5);
    assert.equal(d.estimatedValueRand, 21.09);
  }
});

test('detects a missing purchase when meter balance jumps up without a logged purchase and recovers cleanly', () => {
  const entries: ElectricityEntry[] = [
    makePurchase('p0', '2026-12-01', 50, 225, '2026-12-01T08:00:00Z'), // R4.50/kWh
    makeReading('r1', '2026-12-10', 12, '2026-12-10T08:00:00Z'),
    // User forgot to log a ~50 kWh voucher here!
    makeReading('r2', '2026-12-15', 48, '2026-12-15T08:00:00Z'), // Jumped from 12 -> 48 (+36 unlogged min)
    makeReading('r3', '2026-12-18', 30, '2026-12-18T08:00:00Z'), // Normal usage: 48 - 30 = 18 kWh over 3 days
  ];

  const usage = calculateReadingUsage(entries);
  assert.equal(usage.intervals.length, 2);
  assert.equal(usage.missingPurchaseIntervals.length, 1);
  assert.equal(usage.missingPurchaseIntervals[0].missingPurchase, true);
  assert.equal(usage.missingPurchaseIntervals[0].usedKwh, null);
  assert.equal(usage.missingPurchaseIntervals[0].unloggedKwhMin, 36);

  assert.equal(usage.validIntervals.length, 1);
  assert.equal(usage.validIntervals[0].usedKwh, 18);
  assert.equal(usage.validIntervals[0].dailyAvgKwh, 6);
  assert.equal(usage.totalMeasuredUsedKwh, 18);
  assert.equal(usage.dailyUsage.length, 3);
  assert.deepEqual(
    usage.dailyUsage.map((d) => ({ date: d.date, kwh: d.usedKwh })),
    [
      { date: '2026-12-16', kwh: 6 },
      { date: '2026-12-17', kwh: 6 },
      { date: '2026-12-18', kwh: 6 },
    ]
  );

  // Runway forecast must use the clean 6 kWh/day burn rate (30 / 6 = 5 days -> Dec 23)
  const forecast = buildBalanceRunwayForecast(entries, usage, '2026-12-18');
  assert.equal(forecast.lastRecordedBalanceKwh, 30);
  assert.equal(forecast.dailyBurnRateKwh, 6);
  assert.equal(forecast.daysLeftFromLastEvent, 5);
  assert.equal(forecast.projectedRunOutDate, '2026-12-23');
});

test('never hardcodes tariffs when no purchases have been logged', () => {
  const entries: ElectricityEntry[] = [
    makeReading('r1', '2026-12-10', 40),
    makeReading('r2', '2026-12-14', 24),
  ];

  const usage = calculateReadingUsage(entries);
  assert.equal(usage.hasPricing, false);
  assert.equal(usage.overallWeightedRate, null);
  assert.equal(usage.totalMeasuredUsedKwh, 16);
  assert.equal(usage.totalEstimatedValueRand, null);
  assert.equal(usage.dailyUsage[0].usedKwh, 4);
  assert.equal(usage.dailyUsage[0].estimatedValueRand, null);
});

test('splits cross-month reading intervals accurately for weekly/monthly usage and monthly paid vs value used', () => {
  const entries: ElectricityEntry[] = [
    makePurchase('p1', '2026-11-25', 80, 320, '2026-11-25T09:00:00Z'), // R4.00/kWh
    makeReading('r1', '2026-11-28', 60, '2026-11-28T09:00:00Z'),
    makeReading('r2', '2026-12-02', 40, '2026-12-02T09:00:00Z'), // 20 kWh over Nov 29, Nov 30, Dec 1, Dec 2 (5 kWh/day)
    makePurchase('p2', '2026-12-03', 50, 250, '2026-12-03T09:00:00Z'), // R5.00/kWh
  ];

  const usage = calculateReadingUsage(entries);
  const monthlyUsage = buildUsagePeriodSeries(usage, 'monthly');
  assert.equal(monthlyUsage.length, 2);
  assert.equal(monthlyUsage[0].key, '2026-11');
  assert.equal(monthlyUsage[0].usedKwh, 10);
  assert.equal(monthlyUsage[0].estimatedValueRand, 40);
  assert.equal(monthlyUsage[1].key, '2026-12');
  assert.equal(monthlyUsage[1].usedKwh, 10);
  assert.equal(monthlyUsage[1].estimatedValueRand, 40);

  const weeklyUsage = buildUsagePeriodSeries(usage, 'weekly');
  assert.equal(weeklyUsage.length, 2);

  const monthlyComparison = buildMonthlyPaidVsUsedSeries(entries, usage);
  assert.equal(monthlyComparison.length, 2);
  assert.equal(monthlyComparison[0].monthKey, '2026-11');
  assert.equal(monthlyComparison[0].paidRand, 320);
  assert.equal(monthlyComparison[0].usedValueRand, 40);
  assert.equal(monthlyComparison[0].netCreditDiffRand, 280);
  assert.equal(monthlyComparison[1].monthKey, '2026-12');
  assert.equal(monthlyComparison[1].paidRand, 250);
  assert.equal(monthlyComparison[1].usedValueRand, 40);
  assert.equal(monthlyComparison[1].netCreditDiffRand, 210);
});

test('computes per-purchase R/kWh series including same-day multiple purchases and weighted average', () => {
  const entries: ElectricityEntry[] = [
    makePurchase('p1', '2026-11-10', 40, 180, '2026-11-10T09:00:00Z'), // R4.50
    makePurchase('p2', '2026-12-01', 32, 150, '2026-12-01T08:00:00Z'), // R4.688
    makePurchase('p3', '2026-12-01', 20, 100, '2026-12-01T17:00:00Z'), // R5.00
    makeReading('r1', '2026-12-05', 30),
  ];

  const summary = buildPurchaseUnitPriceSeries(entries);
  assert.equal(summary.points.length, 3);
  assert.equal(summary.points[0].ratePerKwh, 4.5);
  assert.equal(summary.points[1].ratePerKwh, 4.688);
  assert.equal(summary.points[2].ratePerKwh, 5);
  assert.equal(summary.points[2].shortLabel, 'Dec 1 (#2)');
  assert.equal(summary.weightedAvgRate, 4.674); // 430 / 92 = 4.6739...
  assert.equal(summary.minRate, 4.5);
  assert.equal(summary.maxRate, 5);
  assert.equal(summary.latestRate, 5);
});
