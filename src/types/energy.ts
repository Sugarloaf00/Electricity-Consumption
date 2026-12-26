export type CurrencyCode = 'ZAR';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
}

export type EntryType = 'purchase' | 'reading';

export interface ElectricityEntry {
  id: string;
  /** 'purchase' adds kWh & records R paid; 'reading' records current prepaid meter kWh to calculate actual usage */
  type?: EntryType;
  /** ISO calendar date: YYYY-MM-DD */
  date: string;
  /** For purchases: kWh bought. For readings: computed/recorded kWh used (0 for initial baseline) */
  kwh: number;
  /** Amount paid in R (ZAR) — 0 for meter readings */
  cost: number;
  /** Meter screen reading in kWh when logging a meter check */
  meterReading?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReconciledEntry extends ElectricityEntry {
  entryType: EntryType;
  boughtKwh: number;
  usedKwh: number;
  balanceBefore: number | null;
  balanceAfter: number;
}

export type Granularity = 'daily' | 'weekly' | 'monthly';

export interface PeriodSummary {
  key: string;
  label: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
  entryCount: number;
  activeDays: number;
  totalKwh: number;
  boughtKwh: number;
  usedKwh: number;
  endingBalance: number | null;
  totalCost: number;
  avgRate: number;
  avgDailyKwh: number;
  avgDailyCost: number;
}

export interface OverviewMetrics {
  totalKwh: number;
  totalBoughtKwh: number;
  totalUsedKwh: number;
  totalCost: number;
  entryCount: number;
  purchaseCount: number;
  readingCount: number;
  avgRate: number;
  avgDailyKwh: number;
  avgDailyUsedKwh: number;
  avgDailyCost: number;
  currentMeterBalance: number | null;
  estimatedDaysLeft: number | null;
  currentMonthKwh: number;
  currentMonthCost: number;
  previousMonthCost: number;
  monthCostChangePct: number | null;
  peakDay: { date: string; kwh: number; cost: number } | null;
}

export type ReportFilterMode = 'all' | 'months' | 'custom';

export interface ReportFilterOptions {
  mode: ReportFilterMode;
  selectedMonths?: string[];
  startDate?: string;
  endDate?: string;
}

export interface AvailableMonthOption {
  key: string; // YYYY-MM
  label: string; // e.g. Dec 2026
  count: number;
}
