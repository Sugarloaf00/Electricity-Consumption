import React, { useMemo, useState } from 'react';
import { MagnifyingGlass, PencilSimple, Plus, Trash } from '@phosphor-icons/react';
import { CurrencyCode, ElectricityEntry } from '../types/energy';
import {
  formatHumanDate,
  formatKwh,
  formatMoney,
  reconcileMeterTimeline,
  round2,
} from '../utils/electricity';
import { BezelCard, PrimaryPillButton } from './BezelCard';

interface HistoryViewProps {
  entries: ElectricityEntry[];
  currency: CurrencyCode;
  onEditEntry: (entry: ElectricityEntry) => void;
  onDeleteEntry: (entry: ElectricityEntry) => void;
  onOpenQuickLog: () => void;
}

export function HistoryView({
  entries,
  currency,
  onEditEntry,
  onDeleteEntry,
  onOpenQuickLog,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const timeline = reconcileMeterTimeline(entries).reverse();
    return timeline.filter((entry) => {
      if (!q) return true;
      const human = formatHumanDate(entry.date).toLowerCase();
      const typeLabel = entry.entryType === 'reading' ? 'meter reading' : 'purchase';
      return (
        entry.date.toLowerCase().includes(q) ||
        human.includes(q) ||
        typeLabel.includes(q)
      );
    });
  }, [entries, search]);

  return (
    <div className="space-y-6 animate-soft-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111315] dark:text-[#F4F5F7]">
            Entry History
          </h1>
          <p className="mt-1 text-sm text-[#5B616A] dark:text-[#949BA6]">
            {entries.length} {entries.length === 1 ? 'logged entry' : 'logged entries'} · Search,
            edit, or delete purchases and meter readings
          </p>
        </div>
        <PrimaryPillButton
          onClick={onOpenQuickLog}
          icon={<Plus size={15} weight="light" />}
        >
          Log Entry
        </PrimaryPillButton>
      </div>

      <BezelCard innerClassName="p-4 sm:p-7">
        {/* Search Row */}
        <div className="pb-5 border-b border-black/[0.06] dark:border-white/[0.07]">
          <div className="relative max-w-md">
            <MagnifyingGlass
              size={16}
              weight="light"
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280] dark:text-[#8A92A0]"
            />
            <input
              type="search"
              aria-label="Search entries by date or type"
              placeholder="Search by date, purchase, or reading..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-w-0 max-w-full h-11 pl-10 pr-4 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] text-base sm:text-sm text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 text-center">
            <p className="font-display text-base font-semibold text-[#111315] dark:text-[#F4F5F7]">
              {entries.length === 0 ? 'No entries recorded yet' : 'No entries match that search'}
            </p>
            <p className="mt-1 text-sm text-[#5B616A] dark:text-[#949BA6]">
              {entries.length === 0
                ? 'Click Log Entry to record your first purchase or meter reading.'
                : 'Try clearing your search to view all entries.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Scannable List */}
            <div className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.07] sm:hidden">
              {filtered.map((entry) => {
                const humanDate = formatHumanDate(entry.date);
                const isReading = entry.entryType === 'reading';
                const rate = entry.boughtKwh > 0 ? round2(entry.cost / entry.boughtKwh) : 0;

                return (
                  <div key={entry.id} className="py-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-mono text-xs tabular-nums text-[#111315] dark:text-[#F4F5F7] font-medium">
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
                        <div className="mt-0.5 text-xs text-[#5B616A] dark:text-[#949BA6] font-mono tabular-nums">
                          {isReading
                            ? `Meter: ${formatKwh(entry.meterReading ?? 0)} · Used ${formatKwh(entry.usedKwh)}`
                            : `${formatMoney(rate, currency)}/kWh · Bal ${formatKwh(entry.balanceAfter)}`}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                          {isReading
                            ? formatKwh(entry.usedKwh)
                            : formatMoney(entry.cost, currency)}
                        </div>
                        <div className="font-mono text-xs tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                          {isReading ? 'used' : `+${formatKwh(entry.boughtKwh)}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        aria-label={`Edit mobile ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                        className="px-3 py-1.5 text-xs font-medium rounded-full bg-black/[0.04] dark:bg-white/[0.06] text-[#111315] dark:text-[#F4F5F7] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry)}
                        aria-label={`Delete mobile ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                        className="px-3 py-1.5 text-xs font-medium rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop High-Density Table (No Sync State Column) */}
            <div className="hidden sm:block mt-4 overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse min-w-[580px]">
                <thead>
                  <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-xs font-medium text-[#5B616A] dark:text-[#949BA6]">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3 text-right">Amount Paid</th>
                    <th className="py-3 px-3 text-right">Bought / Used</th>
                    <th className="py-3 px-3 text-right">Meter Balance</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-sm">
                  {filtered.map((entry) => {
                    const humanDate = formatHumanDate(entry.date);
                    const isReading = entry.entryType === 'reading';

                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.025] transition-colors"
                      >
                        <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                          {humanDate}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs font-medium">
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
                        <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7] whitespace-nowrap">
                          {isReading ? '—' : formatMoney(entry.cost, currency)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {isReading ? (
                            <span className="text-sky-700 dark:text-sky-400">
                              -{formatKwh(entry.usedKwh)} used
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              +{formatKwh(entry.boughtKwh)}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6] whitespace-nowrap">
                          {formatKwh(entry.balanceAfter)}
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditEntry(entry)}
                              aria-label={`Edit ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#5B616A] hover:text-[#111315] hover:bg-black/[0.05] dark:text-[#949BA6] dark:hover:text-[#F4F5F7] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                            >
                              <PencilSimple size={16} weight="light" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(entry)}
                              aria-label={`Delete ${isReading ? 'reading' : 'purchase'} on ${humanDate}`}
                              className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#5B616A] hover:text-rose-600 hover:bg-rose-500/10 dark:text-[#949BA6] dark:hover:text-rose-400 transition-colors cursor-pointer"
                            >
                              <Trash size={16} weight="light" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </BezelCard>
    </div>
  );
}
