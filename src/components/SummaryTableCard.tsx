import React, { useState } from 'react';
import {
  DownloadSimple,
  FileText,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import {
  CurrencyCode,
  ElectricityEntry,
  Granularity,
  PeriodSummary,
  ReconciledEntry,
} from '../types/energy';
import {
  formatHumanDate,
  formatKwh,
  formatMoney,
  round2,
  round3,
} from '../utils/electricity';
import { BezelCard, PrimaryPillButton } from './BezelCard';

interface SummaryTableCardProps {
  summaries: PeriodSummary[];
  reconciledEntries: ReconciledEntry[];
  granularity: Granularity;
  onChangeGranularity: (g: Granularity) => void;
  currency: CurrencyCode;
  onExportCsv: () => void;
  onEditEntry: (entry: ElectricityEntry) => void;
  onDeleteEntry: (entry: ElectricityEntry) => void;
  onOpenReports?: () => void;
  stepNumber?: number;
}

type TableViewMode = 'summary' | 'entries';

export const SummaryTableCard = React.memo(function SummaryTableCard({
  summaries,
  reconciledEntries,
  granularity,
  onChangeGranularity,
  currency,
  onExportCsv,
  onEditEntry,
  onDeleteEntry,
  onOpenReports,
  stepNumber,
}: SummaryTableCardProps) {
  const [viewMode, setViewMode] = useState<TableViewMode>('summary');

  const granTitle =
    granularity === 'daily'
      ? 'Day-to-Day Summary'
      : granularity === 'weekly'
        ? 'Weekly Summary'
        : 'Monthly Summary';

  const rowsNewestFirst = [...summaries].reverse();
  const entriesNewestFirst = [...reconciledEntries].reverse();

  const totals = rowsNewestFirst.reduce(
    (acc, row) => ({
      entries: acc.entries + row.entryCount,
      boughtKwh: round2(acc.boughtKwh + row.boughtKwh),
      usedKwh: round2(acc.usedKwh + row.usedKwh),
      cost: round2(acc.cost + row.totalCost),
    }),
    { entries: 0, boughtKwh: 0, usedKwh: 0, cost: 0 }
  );
  const overallAvgRate = totals.boughtKwh > 0 ? round3(totals.cost / totals.boughtKwh) : 0;

  return (
    <BezelCard innerClassName="p-4 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.07]">
        <div className="flex items-start gap-2.5">
          {stepNumber !== undefined && (
            <span
              aria-hidden="true"
              className="mt-0.5 w-6 h-6 rounded-full bg-[#111315] dark:bg-emerald-500 text-white dark:text-[#08090B] font-mono text-xs font-semibold flex items-center justify-center shrink-0"
            >
              {stepNumber}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
              {stepNumber !== undefined
                ? `Step ${stepNumber}: ${viewMode === 'summary' ? granTitle : 'Manage Entries'} & Export`
                : granTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B616A] dark:text-[#949BA6]">
              {viewMode === 'summary'
                ? `${rowsNewestFirst.length} ${rowsNewestFirst.length === 1 ? 'period' : 'periods'} · Switch between summary totals or individual entries to edit/delete`
                : `${entriesNewestFirst.length} ${entriesNewestFirst.length === 1 ? 'entry' : 'entries'} · Edit or delete any purchase or meter reading`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Summary vs Manage Entries Toggle */}
          <div
            role="group"
            aria-label="Table view mode"
            className="inline-flex max-w-full p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
          >
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              aria-pressed={viewMode === 'summary'}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                viewMode === 'summary'
                  ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
                  : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
              }`}
            >
              Summary
            </button>
            <button
              type="button"
              onClick={() => setViewMode('entries')}
              aria-pressed={viewMode === 'entries'}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                viewMode === 'entries'
                  ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
                  : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
              }`}
            >
              Entries ({entriesNewestFirst.length})
            </button>
          </div>

          {viewMode === 'summary' && (
            <div
              role="group"
              aria-label="Summary table grouping"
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
                  onClick={() => onChangeGranularity(opt.id)}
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
          )}

          <PrimaryPillButton
            variant="secondary"
            size="sm"
            onClick={onExportCsv}
            disabled={rowsNewestFirst.length === 0}
            icon={<DownloadSimple size={14} weight="light" />}
          >
            Export CSV
          </PrimaryPillButton>

          {onOpenReports && (
            <PrimaryPillButton
              variant="secondary"
              size="sm"
              onClick={onOpenReports}
              icon={<FileText size={14} weight="light" />}
            >
              Generate Report
            </PrimaryPillButton>
          )}
        </div>
      </div>

      {entriesNewestFirst.length === 0 ? (
        <div className="py-7 text-center text-sm text-[#5B616A] dark:text-[#949BA6]">
          Totals and logged entries will appear here as soon as you save your first purchase or meter reading.
        </div>
      ) : viewMode === 'entries' ? (
        <div key="entries-list" className="mt-4 animate-soft-reveal">
          {/* Mobile Manage Entries */}
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] sm:hidden">
            {entriesNewestFirst.map((item) => {
              const humanDate = formatHumanDate(item.date);
              const isReading = item.entryType === 'reading';
              return (
                <div key={item.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#111315] dark:text-[#F4F5F7]">
                      {humanDate} ·{' '}
                      <span
                        className={
                          isReading
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {isReading ? 'Meter Reading' : 'Purchase'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                      {isReading
                        ? `Meter: ${formatKwh(item.meterReading ?? 0)} · Used ${formatKwh(item.usedKwh)}`
                        : `${formatMoney(item.cost, currency)} · +${formatKwh(item.boughtKwh)} · Bal ${formatKwh(item.balanceAfter)}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditEntry(item)}
                      aria-label={`Edit ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                      className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#5B616A] hover:text-[#111315] hover:bg-black/[0.05] dark:text-[#949BA6] dark:hover:text-[#F4F5F7] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <PencilSimple size={15} weight="light" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(item)}
                      aria-label={`Delete ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                      className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#5B616A] hover:text-rose-600 hover:bg-rose-500/10 dark:text-[#949BA6] dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash size={15} weight="light" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Manage Entries Table */}
          <div className="hidden sm:block overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-xs font-medium text-[#5B616A] dark:text-[#949BA6]">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3 text-right">Details</th>
                  <th className="py-2.5 px-3 text-right">Meter Balance</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                {entriesNewestFirst.map((item) => {
                  const humanDate = formatHumanDate(item.date);
                  const isReading = item.entryType === 'reading';
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#111315] dark:text-[#F4F5F7] whitespace-nowrap">
                        {humanDate}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs font-medium">
                        <span
                          className={
                            isReading
                              ? 'text-sky-700 dark:text-sky-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {isReading ? 'Meter Reading' : 'Purchase'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] whitespace-nowrap">
                        {isReading ? (
                          <span>
                            Used {formatKwh(item.usedKwh)}{' '}
                            <span className="text-xs text-[#5B616A] dark:text-[#949BA6]">
                              (read {formatKwh(item.meterReading ?? 0)})
                            </span>
                          </span>
                        ) : (
                          <span>
                            {formatMoney(item.cost, currency)}{' '}
                            <span className="text-xs text-emerald-700 dark:text-emerald-400">
                              (+{formatKwh(item.boughtKwh)})
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6] whitespace-nowrap">
                        {formatKwh(item.balanceAfter)}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditEntry(item)}
                            aria-label={`Edit ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#5B616A] hover:text-[#111315] hover:bg-black/[0.05] dark:text-[#949BA6] dark:hover:text-[#F4F5F7] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                          >
                            <PencilSimple size={15} weight="light" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(item)}
                            aria-label={`Delete ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#5B616A] hover:text-rose-600 hover:bg-rose-500/10 dark:text-[#949BA6] dark:hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash size={15} weight="light" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div key="summary-view" className="animate-soft-reveal">
          {/* Mobile Scannable Summary List */}
          <div className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.07] sm:hidden">
            {rowsNewestFirst.map((row) => (
              <div key={row.key} className="py-3.5 flex items-start justify-between gap-3">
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
                  {row.endingBalance !== null && (
                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-sky-700 dark:text-sky-400">
                      Bal {formatKwh(row.endingBalance)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div className="pt-4 flex items-center justify-between gap-3 border-t-2 border-black/[0.1] dark:border-white/[0.12]">
              <div>
                <div className="text-sm font-semibold text-[#111315] dark:text-[#F4F5F7]">
                  All Logged Periods
                </div>
                <div className="text-xs font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                  Bought {formatKwh(totals.boughtKwh)} · Used {formatKwh(totals.usedKwh)}
                </div>
              </div>
              <div className="font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatMoney(totals.cost, currency)}
              </div>
            </div>
          </div>

          {/* Desktop High-Density Summary Table */}
          <div className="hidden sm:block mt-4 overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-xs font-medium text-[#5B616A] dark:text-[#949BA6]">
                  <th className="py-3 pr-4">Period</th>
                  <th className="py-3 px-3 text-right">Bought (kWh)</th>
                  <th className="py-3 px-3 text-right">Used (kWh)</th>
                  <th className="py-3 px-3 text-right">Meter Bal.</th>
                  <th className="py-3 px-3 text-right">Avg Rate</th>
                  <th className="py-3 pl-3 text-right">Total Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                {rowsNewestFirst.map((row) => (
                  <tr
                    key={row.key}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors"
                  >
                    <td className="py-3.5 pr-4 font-medium text-[#111315] dark:text-[#F4F5F7] whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatKwh(row.boughtKwh)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                      {formatKwh(row.usedKwh)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                      {row.endingBalance !== null ? formatKwh(row.endingBalance) : '—'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                      {row.avgRate > 0 ? `${formatMoney(row.avgRate, currency)}/kWh` : '—'}
                    </td>
                    <td className="py-3.5 pl-3 text-right font-mono font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                      {formatMoney(row.totalCost, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-black/[0.1] dark:border-white/[0.12] text-sm font-semibold text-[#111315] dark:text-[#F4F5F7]">
                  <td className="pt-4 pr-4">All Logged Periods</td>
                  <td className="pt-4 px-3 text-right font-mono tabular-nums">
                    {formatKwh(totals.boughtKwh)}
                  </td>
                  <td className="pt-4 px-3 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                    {formatKwh(totals.usedKwh)}
                  </td>
                  <td className="pt-4 px-3 text-right font-mono tabular-nums">—</td>
                  <td className="pt-4 px-3 text-right font-mono tabular-nums">
                    {overallAvgRate > 0 ? `${formatMoney(overallAvgRate, currency)}/kWh` : '—'}
                  </td>
                  <td className="pt-4 pl-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatMoney(totals.cost, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </BezelCard>
  );
});
