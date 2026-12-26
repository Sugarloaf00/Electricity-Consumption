import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateEntries,
  buildCsvReport,
  buildCumulativeSeries,
  buildMeterBalanceSeries,
  buildSpendShareSlices,
  buildTopSpendPeriods,
  calculateEffectiveRate,
  computeOverviewMetrics,
  filterEntriesByReportRange,
  getAvailableMonths,
  reconcileMeterTimeline,
} from './electricity';
import { ElectricityEntry } from '../types/energy';

test('calculateEffectiveRate computes exact price per kWh for R150 / 32 kWh and validates inputs', () => {
  const ok = calculateEffectiveRate(150, 32);
  assert.equal(ok.error, null);
  assert.equal(ok.ratePerKwh, 4.6875);

  const badAmount = calculateEffectiveRate(0, 32);
  assert.equal(badAmount.ratePerKwh, null);
  assert.ok(badAmount.error);

  const badKwh = calculateEffectiveRate(150, -5);
  assert.equal(badKwh.ratePerKwh, null);
  assert.ok(badKwh.error);
});

test('reconcileMeterTimeline adds purchases onto meter balance and calculates actual kWh used from readings', () => {
  const entries: ElectricityEntry[] = [
    {
      id: 'r1',
      type: 'reading',
      date: '2026-12-20',
      kwh: 0,
      cost: 0,
      meterReading: 20,
      createdAt: '2026-12-20T08:00:00Z',
      updatedAt: '2026-12-20T08:00:00Z',
    },
    {
      id: 'p1',
      type: 'purchase',
      date: '2026-12-21',
      kwh: 32,
      cost: 150,
      createdAt: '2026-12-21T09:00:00Z',
      updatedAt: '2026-12-21T09:00:00Z',
    },
    {
      id: 'r2',
      type: 'reading',
      date: '2026-12-24',
      kwh: 0,
      cost: 0,
      meterReading: 34,
      createdAt: '2026-12-24T10:00:00Z',
      updatedAt: '2026-12-24T10:00:00Z',
    },
    {
      id: 'p2',
      type: 'purchase',
      date: '2026-12-25',
      kwh: 43,
      cost: 200,
      createdAt: '2026-12-25T11:00:00Z',
      updatedAt: '2026-12-25T11:00:00Z',
    },
    {
      id: 'r3',
      type: 'reading',
      date: '2026-12-26',
      kwh: 0,
      cost: 0,
      meterReading: 65,
      createdAt: '2026-12-26T12:00:00Z',
      updatedAt: '2026-12-26T12:00:00Z',
    },
  ];

  const timeline = reconcileMeterTimeline(entries);
  assert.equal(timeline.length, 5);
  assert.equal(timeline[0].balanceAfter, 20);
  assert.equal(timeline[1].balanceAfter, 52);
  assert.equal(timeline[2].usedKwh, 18);
  assert.equal(timeline[3].balanceAfter, 77);
  assert.equal(timeline[4].usedKwh, 12);
  assert.equal(timeline[4].balanceAfter, 65);

  const metrics = computeOverviewMetrics(entries, '2026-12-26');
  assert.equal(metrics.currentMeterBalance, 65);
  assert.equal(metrics.totalBoughtKwh, 75);
  assert.equal(metrics.totalUsedKwh, 30);
  assert.equal(metrics.totalCost, 350);
  assert.equal(metrics.avgDailyUsedKwh, 5);
  assert.equal(metrics.estimatedDaysLeft, 13);

  const balanceSeries = buildMeterBalanceSeries(entries);
  assert.equal(balanceSeries.length, 5);
  assert.equal(balanceSeries[4].balance, 65);
});

test('aggregates entries cleanly across daily, weekly, and monthly views', () => {
  const entries: ElectricityEntry[] = [
    { id: 'e1', date: '2026-11-30', kwh: 32, cost: 150, createdAt: '2026-11-30T10:00:00Z', updatedAt: '2026-11-30T10:00:00Z' },
    { id: 'e2', date: '2026-12-01', kwh: 64, cost: 300, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
    { id: 'e3', date: '2026-12-01', kwh: 16, cost: 75, createdAt: '2026-12-01T18:00:00Z', updatedAt: '2026-12-01T18:00:00Z' },
    { id: 'e4', date: '2026-12-15', kwh: 40, cost: 190, createdAt: '2026-12-15T10:00:00Z', updatedAt: '2026-12-15T10:00:00Z' },
  ];

  const daily = aggregateEntries(entries, 'daily');
  assert.equal(daily.length, 3);
  assert.equal(daily[1].totalKwh, 80);
  assert.equal(daily[1].totalCost, 375);

  const weekly = aggregateEntries(entries, 'weekly');
  assert.equal(weekly.length, 2);

  const monthly = aggregateEntries(entries, 'monthly');
  assert.equal(monthly.length, 2);
  assert.equal(monthly[1].totalCost, 565);
});

test('report month & custom date filters and CSV export work cleanly', () => {
  const entries: ElectricityEntry[] = [
    { id: 'oct', type: 'purchase', date: '2026-10-12', kwh: 40, cost: 185, createdAt: '2026-10-12T10:00:00Z', updatedAt: '2026-10-12T10:00:00Z' },
    { id: 'nov', type: 'purchase', date: '2026-11-18', kwh: 50, cost: 230, createdAt: '2026-11-18T10:00:00Z', updatedAt: '2026-11-18T10:00:00Z' },
    { id: 'dec1', type: 'purchase', date: '2026-12-20', kwh: 32, cost: 150, createdAt: '2026-12-20T12:00:00Z', updatedAt: '2026-12-20T12:00:00Z' },
    { id: 'dec2', type: 'reading', date: '2026-12-22', kwh: 0, cost: 0, meterReading: 20, createdAt: '2026-12-22T12:00:00Z', updatedAt: '2026-12-22T12:00:00Z' },
  ];

  const months = getAvailableMonths(entries);
  assert.equal(months.length, 3);
  assert.equal(months[0].key, '2026-12');
  assert.equal(months[0].label, 'Dec 2026');
  assert.equal(months[0].count, 2);

  const decOnly = filterEntriesByReportRange(entries, {
    mode: 'months',
    selectedMonths: ['2026-12'],
  });
  assert.equal(decOnly.length, 2);

  const novAndDec = filterEntriesByReportRange(entries, {
    mode: 'months',
    selectedMonths: ['2026-11', '2026-12'],
  });
  assert.equal(novAndDec.length, 3);

  const custom = filterEntriesByReportRange(entries, {
    mode: 'custom',
    startDate: '2026-11-01',
    endDate: '2026-12-20',
  });
  assert.equal(custom.length, 2);
  assert.deepEqual(custom.map((e) => e.id), ['nov', 'dec1']);

  const summaries = aggregateEntries(decOnly, 'monthly');
  const csv = buildCsvReport(decOnly, summaries, 'monthly', 'ZAR');
  assert.ok(csv.includes('Dec 2026'));
  assert.ok(csv.includes('Purchase,150.00,32.00'));
  assert.ok(csv.includes('Meter Reading,0.00,0.00,20.00,12.00,20.00'));
});

test('chart helpers compute spend share slices with Other grouping, cumulative totals, and top rankings', () => {
  const entries: ElectricityEntry[] = [
    { id: '1', date: '2026-12-01', kwh: 20, cost: 100, createdAt: '', updatedAt: '' },
    { id: '2', date: '2026-12-02', kwh: 50, cost: 250, createdAt: '', updatedAt: '' },
    { id: '3', date: '2026-12-03', kwh: 30, cost: 150, createdAt: '', updatedAt: '' },
    { id: '4', date: '2026-12-04', kwh: 40, cost: 200, createdAt: '', updatedAt: '' },
    { id: '5', date: '2026-12-05', kwh: 10, cost: 50, createdAt: '', updatedAt: '' },
    { id: '6', date: '2026-12-06', kwh: 12, cost: 60, createdAt: '', updatedAt: '' },
  ];
  const daily = aggregateEntries(entries, 'daily');

  const slices = buildSpendShareSlices(daily, 5);
  assert.equal(slices.length, 5);
  assert.equal(slices[0].value, 250);
  assert.equal(slices[4].name, 'Other (2)');
  assert.equal(slices[4].value, 110);

  const cumulative = buildCumulativeSeries(daily);
  assert.equal(cumulative[5].cumulativeCost, 810);

  const top3 = buildTopSpendPeriods(daily, 3);
  assert.equal(top3.length, 3);
  assert.equal(top3[0].totalCost, 250);
});
