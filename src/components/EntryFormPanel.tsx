import React, { useEffect, useMemo, useState } from 'react';
import { Check, Gauge, Lightning, X } from '@phosphor-icons/react';
import { CurrencyCode, ElectricityEntry, EntryType } from '../types/energy';
import {
  calculateEffectiveRate,
  formatKwh,
  formatMoney,
  getEntryType,
  getTodayIsoDate,
  round2,
  round3,
} from '../utils/electricity';
import { BezelCard, PrimaryPillButton } from './BezelCard';

export interface SaveEntryPayload {
  id?: string;
  type: EntryType;
  date: string;
  kwh: number;
  cost: number;
  meterReading?: number;
}

interface EntryFormPanelProps {
  currency: CurrencyCode;
  currentMeterBalance?: number | null;
  avgRate?: number;
  editingEntry?: ElectricityEntry | null;
  onSave: (payload: SaveEntryPayload) => void;
  onCancel?: () => void;
  title?: string;
  compact?: boolean;
  stepNumber?: number;
}

export function EntryFormPanel({
  currency,
  currentMeterBalance = null,
  avgRate = 0,
  editingEntry = null,
  onSave,
  onCancel,
  title,
  compact = false,
  stepNumber,
}: EntryFormPanelProps) {
  const initialMode: EntryType = editingEntry ? getEntryType(editingEntry) : 'purchase';

  const [mode, setMode] = useState<EntryType>(initialMode);
  const [date, setDate] = useState<string>(editingEntry?.date || getTodayIsoDate());
  const [amountPaid, setAmountPaid] = useState<string>(
    editingEntry && initialMode === 'purchase' ? String(editingEntry.cost) : ''
  );
  const [kwhInput, setKwhInput] = useState<string>(
    editingEntry && initialMode === 'purchase' ? String(editingEntry.kwh) : ''
  );
  const [meterReadingInput, setMeterReadingInput] = useState<string>(
    editingEntry && initialMode === 'reading' && editingEntry.meterReading !== undefined
      ? String(editingEntry.meterReading)
      : ''
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingEntry) return;
    const t = getEntryType(editingEntry);
    setMode(t);
    setDate(editingEntry.date);
    setAmountPaid(t === 'purchase' ? String(editingEntry.cost) : '');
    setKwhInput(t === 'purchase' ? String(editingEntry.kwh) : '');
    setMeterReadingInput(
      t === 'reading' && editingEntry.meterReading !== undefined
        ? String(editingEntry.meterReading)
        : ''
    );
    setError(null);
  }, [editingEntry]);

  const purchasePreview = useMemo(() => {
    const paid = Number(amountPaid);
    const units = Number(kwhInput);
    const safePaid = Number.isFinite(paid) && paid > 0 ? round2(paid) : 0;
    const safeUnits = Number.isFinite(units) && units > 0 ? round3(units) : 0;
    const rate =
      safePaid > 0 && safeUnits > 0
        ? calculateEffectiveRate(safePaid, safeUnits).ratePerKwh
        : null;
    const baseBalance = currentMeterBalance ?? 0;
    const nextBalance = round2(baseBalance + safeUnits);
    return { paid: safePaid, units: safeUnits, rate, baseBalance, nextBalance };
  }, [amountPaid, kwhInput, currentMeterBalance]);

  const readingPreview = useMemo(() => {
    const parsed = Number(meterReadingInput);
    const hasValue = meterReadingInput.trim() !== '' && Number.isFinite(parsed) && parsed >= 0;
    const reading = hasValue ? round3(parsed) : null;
    if (reading === null) {
      return { reading: null, usedKwh: null, estCost: null, isBaseline: currentMeterBalance === null };
    }
    if (currentMeterBalance === null) {
      return { reading, usedKwh: 0, estCost: 0, isBaseline: true };
    }
    const usedKwh = currentMeterBalance > reading ? round2(currentMeterBalance - reading) : 0;
    const estCost = avgRate > 0 ? round2(usedKwh * avgRate) : null;
    return { reading, usedKwh, estCost, isBaseline: false };
  }, [meterReadingInput, currentMeterBalance, avgRate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!date) {
      setError('Please pick a date.');
      return;
    }

    if (mode === 'purchase') {
      const paidNum = Number(amountPaid);
      const unitsNum = Number(kwhInput);
      const check = calculateEffectiveRate(paidNum, unitsNum);
      if (check.error) {
        setError(check.error);
        return;
      }

      onSave({
        id: editingEntry?.id,
        type: 'purchase',
        date,
        cost: round2(paidNum),
        kwh: round3(unitsNum),
      });

      if (!editingEntry) {
        setAmountPaid('');
        setKwhInput('');
      }
      return;
    }

    const readingNum = Number(meterReadingInput);
    if (meterReadingInput.trim() === '' || !Number.isFinite(readingNum) || readingNum < 0) {
      setError('Enter the kWh currently showing on your meter (0 or higher).');
      return;
    }

    onSave({
      id: editingEntry?.id,
      type: 'reading',
      date,
      cost: 0,
      kwh: 0,
      meterReading: round3(readingNum),
    });

    if (!editingEntry) {
      setMeterReadingInput('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-3.5' : 'space-y-4'} noValidate>
      <div className="flex items-start justify-between gap-3">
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
                ? `Step ${stepNumber}: ${title || 'Log Purchase or Reading'}`
                : title || (editingEntry ? 'Edit Entry' : 'Log Purchase or Reading')}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B616A] dark:text-[#949BA6]">
              {mode === 'purchase'
                ? 'Bought units add automatically onto your meter balance.'
                : 'Enter what your meter shows now to track exact kWh used.'}
            </p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close entry form"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#5B616A] hover:text-[#111315] hover:bg-black/[0.05] dark:text-[#949BA6] dark:hover:text-[#F4F5F7] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X size={18} weight="light" />
          </button>
        )}
      </div>

      {/* Mode Switcher: Buy Units vs Meter Reading */}
      <div
        role="group"
        aria-label="Entry type"
        className="grid grid-cols-2 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]"
      >
        <button
          type="button"
          onClick={() => {
            setMode('purchase');
            setError(null);
          }}
          aria-pressed={mode === 'purchase'}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
            mode === 'purchase'
              ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
              : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
          }`}
        >
          <Lightning size={14} weight="light" />
          Buy Units
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('reading');
            setError(null);
          }}
          aria-pressed={mode === 'reading'}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
            mode === 'reading'
              ? 'bg-white dark:bg-[#1E232B] text-[#111315] dark:text-[#F4F5F7] shadow-xs'
              : 'text-[#5B616A] dark:text-[#949BA6] hover:text-[#111315] dark:hover:text-[#F4F5F7]'
          }`}
        >
          <Gauge size={14} weight="light" />
          Meter Reading
        </button>
      </div>

      <div>
        <label
          htmlFor={editingEntry ? 'edit-entry-date' : 'entry-date'}
          className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB] mb-1"
        >
          Date
        </label>
        <input
          id={editingEntry ? 'edit-entry-date' : 'entry-date'}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
          className="w-full min-w-0 max-w-full appearance-none h-10 px-3.5 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] dark:[color-scheme:dark] text-base sm:text-sm font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {mode === 'purchase' ? (
        <div key="purchase-fields" className="space-y-3.5 animate-soft-reveal">
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={editingEntry ? 'edit-entry-amount' : 'entry-amount'}
                className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB] mb-1"
              >
                Amount Paid (R)
              </label>
              <input
                id={editingEntry ? 'edit-entry-amount' : 'entry-amount'}
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="e.g. 150"
                value={amountPaid}
                onChange={(e) => {
                  setAmountPaid(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] text-base font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor={editingEntry ? 'edit-entry-kwh' : 'entry-kwh'}
                className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB] mb-1"
              >
                Units Bought (kWh)
              </label>
              <input
                id={editingEntry ? 'edit-entry-kwh' : 'entry-kwh'}
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="e.g. 32"
                value={kwhInput}
                onChange={(e) => {
                  setKwhInput(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] text-base font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Live Purchase Preview + Meter Add-Up */}
          <div className="rounded-xl p-3.5 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.06] dark:border-white/[0.07] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                  Amount Paid ·{' '}
                  <span className="font-mono tabular-nums">+{purchasePreview.units.toFixed(1)} kWh</span>
                </div>
                <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                  {formatMoney(purchasePreview.paid, currency)}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">Price per kWh</div>
                <div className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {purchasePreview.rate !== null ? `R${purchasePreview.rate.toFixed(2)} / kWh` : '—'}
                </div>
              </div>
            </div>

            {!editingEntry && (
              <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums">
                <span className="text-[#5B616A] dark:text-[#949BA6]">New Meter Balance</span>
                <span className="font-semibold text-[#111315] dark:text-[#F4F5F7]">
                  {currentMeterBalance !== null
                    ? `${purchasePreview.baseBalance.toFixed(1)} + ${purchasePreview.units.toFixed(1)} = ${purchasePreview.nextBalance.toFixed(1)} kWh`
                    : `${purchasePreview.nextBalance.toFixed(1)} kWh`}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div key="reading-fields" className="space-y-3.5 animate-soft-reveal">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor={editingEntry ? 'edit-meter-reading' : 'entry-meter-reading'}
                className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
              >
                Current Meter Reading (kWh)
              </label>
              {currentMeterBalance !== null && !editingEntry && (
                <span className="text-[11px] font-mono tabular-nums text-[#5B616A] dark:text-[#949BA6]">
                  Last: {formatKwh(currentMeterBalance)}
                </span>
              )}
            </div>
            <input
              id={editingEntry ? 'edit-meter-reading' : 'entry-meter-reading'}
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              placeholder={
                currentMeterBalance !== null
                  ? `e.g. ${Math.max(0, round2(currentMeterBalance - 12))}`
                  : 'e.g. 20.5'
              }
              value={meterReadingInput}
              onChange={(e) => {
                setMeterReadingInput(e.target.value);
                if (error) setError(null);
              }}
              className="w-full h-10 px-3.5 rounded-xl bg-[#F6F6F3] dark:bg-[#0D1014] text-base font-mono tabular-nums text-[#111315] dark:text-[#F4F5F7] ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>

          {/* Live Usage Delta Preview */}
          <div className="rounded-xl p-3.5 bg-[#F6F6F3] dark:bg-[#0D1014] border border-black/[0.06] dark:border-white/[0.07]">
            {readingPreview.reading === null ? (
              <div className="text-xs text-[#5B616A] dark:text-[#949BA6]">
                {currentMeterBalance !== null
                  ? `Type the kWh left on your meter screen. We will subtract it from ${formatKwh(currentMeterBalance)} to calculate your exact usage.`
                  : 'Enter what your meter shows right now to set your starting balance. Future purchases will add onto it.'}
              </div>
            ) : readingPreview.isBaseline ? (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                    Starting Meter Balance
                  </div>
                  <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#111315] dark:text-[#F4F5F7]">
                    {formatKwh(readingPreview.reading)}
                  </div>
                </div>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 text-right max-w-[140px]">
                  Purchases will add onto this balance
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">
                    Electricity Used ({formatKwh(currentMeterBalance ?? 0)} →{' '}
                    {formatKwh(readingPreview.reading)})
                  </div>
                  <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-sky-700 dark:text-sky-400">
                    {formatKwh(readingPreview.usedKwh ?? 0)}
                  </div>
                </div>
                {readingPreview.estCost !== null && (readingPreview.usedKwh ?? 0) > 0 && (
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-[11px] text-[#5B616A] dark:text-[#949BA6]">Est. Value</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#111315] dark:text-[#F4F5F7]">
                      ~{formatMoney(readingPreview.estCost, currency)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 ring-1 ring-rose-500/20"
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-1">
        {onCancel && (
          <PrimaryPillButton variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </PrimaryPillButton>
        )}
        <PrimaryPillButton
          type="submit"
          size="md"
          icon={<Check size={15} weight="light" />}
        >
          {editingEntry
            ? 'Save Changes'
            : mode === 'purchase'
              ? 'Save Purchase'
              : 'Save Reading'}
        </PrimaryPillButton>
      </div>
    </form>
  );
}

interface QuickLogModalProps extends EntryFormPanelProps {
  open: boolean;
}

export function QuickLogModal({ open, onCancel, ...rest }: QuickLogModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-md animate-soft-reveal overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Log electricity purchase or meter reading"
    >
      <div className="w-full max-w-lg my-auto">
        <BezelCard innerClassName="p-4 sm:p-7">
          <EntryFormPanel onCancel={onCancel} {...rest} />
        </BezelCard>
      </div>
    </div>
  );
}
