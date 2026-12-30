import React, { useEffect } from 'react';
import { ArrowCounterClockwise, Check, Palette, SlidersHorizontal, X } from '@phosphor-icons/react';
import {
  ACCENT_SWATCHES,
  CHART_ACCENT_PRESETS,
  ChartAccents,
  DEFAULT_CHART_ACCENTS,
  isDefaultChartAccents,
  matchAccentPresetId,
  normalizeHexColor,
  resolveChartColors,
} from '../utils/chartTheme';
import { BezelCard, PrimaryPillButton } from './BezelCard';

interface SettingsModalProps {
  open: boolean;
  accents: ChartAccents;
  onChangeAccents: (next: ChartAccents) => void;
  onResetAccents: () => void;
  onClose: () => void;
}

const ACCENT_ROWS: Array<{
  key: keyof ChartAccents;
  label: string;
  description: string;
}> = [
  {
    key: 'usage',
    label: 'Usage (kWh)',
    description: 'Daily/weekly/monthly usage & Value Used bars',
  },
  {
    key: 'paid',
    label: 'Balance & Paid (R)',
    description: 'Meter balance, R cost view & Monthly Paid bars',
  },
  {
    key: 'rate',
    label: 'Forecast & Price (R/kWh)',
    description: 'Projected run-out line & cost per kWh chart',
  },
];

export function SettingsModal({
  open,
  accents,
  onChangeAccents,
  onResetAccents,
  onClose,
}: SettingsModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const activePresetId = matchAccentPresetId(accents);
  const isDefault = isDefaultChartAccents(accents);
  const previewColors = resolveChartColors(accents);

  const handleSetRoleColor = (role: keyof ChartAccents, hex: string) => {
    const clean = normalizeHexColor(hex, DEFAULT_CHART_ACCENTS[role]);
    onChangeAccents({
      ...accents,
      [role]: clean,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-md animate-soft-reveal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col">
        <BezelCard innerClassName="p-4 sm:p-6 flex flex-col max-h-[90dvh] overflow-hidden">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-black/[0.06] shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-black/[0.04] text-[#111315] flex items-center justify-center shrink-0">
                <SlidersHorizontal size={20} weight="light" />
              </div>
              <div className="min-w-0">
                <h2
                  id="settings-modal-title"
                  className="font-display text-lg font-bold tracking-tight text-[#111315]"
                >
                  Settings
                </h2>
                <p className="text-xs text-[#5B616A]">
                  Customize chart color accents across Overview and Reports.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#5B616A] hover:text-[#111315] hover:bg-black/[0.05] transition-colors cursor-pointer shrink-0"
            >
              <X size={18} weight="light" />
            </button>
          </div>

          <div className="mt-4 space-y-5 flex-1 min-h-0 overflow-y-auto pr-0.5">
            {/* Live Chart Preview */}
            <div
              className="rounded-2xl p-3.5 sm:p-4 bg-[#F6F6F3] border border-black/[0.06]"
              data-testid="settings-chart-preview"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#5B616A] mb-2.5">
                <span className="inline-flex items-center gap-1.5">
                  <Palette size={14} weight="light" className="text-[#111315]" />
                  Live Chart Preview
                </span>
                <span className="font-mono tabular-nums text-[10px] text-[#5B616A]">
                  {activePresetId
                    ? CHART_ACCENT_PRESETS.find((p) => p.id === activePresetId)?.name
                    : 'Custom'}
                </span>
              </div>

              <div className="grid grid-cols-12 gap-3 items-end bg-white rounded-xl p-3 border border-black/[0.05]">
                {/* Mini usage & paid bars */}
                <div className="col-span-6 flex items-end gap-1.5 h-12">
                  {[
                    { paidH: 70, usageH: 52 },
                    { paidH: 90, usageH: 68 },
                    { paidH: 64, usageH: 78 },
                    { paidH: 82, usageH: 60 },
                  ].map((pair, idx) => (
                    <div key={idx} className="flex-1 flex items-end gap-0.5 h-full">
                      <div
                        className="flex-1 rounded-t-xs transition-colors duration-200"
                        style={{
                          height: `${pair.paidH}%`,
                          backgroundColor: previewColors.paid,
                        }}
                      />
                      <div
                        className="flex-1 rounded-t-xs transition-colors duration-200"
                        style={{
                          height: `${pair.usageH}%`,
                          backgroundColor: previewColors.usage,
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Mini balance + forecast sparkline */}
                <div className="col-span-6 h-12">
                  <svg
                    viewBox="0 0 120 44"
                    className="w-full h-full overflow-visible"
                    aria-hidden="true"
                  >
                    <line
                      x1="0"
                      y1="38"
                      x2="120"
                      y2="38"
                      stroke="rgba(17,19,21,0.08)"
                      strokeDasharray="2 2"
                    />
                    <polyline
                      fill="none"
                      stroke={previewColors.balance}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points="4,28 28,10 54,22 74,8"
                    />
                    <line
                      x1="74"
                      y1="8"
                      x2="114"
                      y2="38"
                      stroke={previewColors.forecast}
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                      strokeLinecap="round"
                    />
                    <circle cx="74" cy="8" r="3" fill={previewColors.balance} />
                    <circle
                      cx="114"
                      cy="38"
                      r="3"
                      fill="#FFFFFF"
                      stroke={previewColors.forecast}
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5" style={{ color: previewColors.usageText }}>
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: previewColors.usage }}
                  />
                  Usage {previewColors.usage}
                </span>
                <span className="inline-flex items-center gap-1.5" style={{ color: previewColors.paidText }}>
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: previewColors.paid }}
                  />
                  Paid {previewColors.paid}
                </span>
                <span className="inline-flex items-center gap-1.5" style={{ color: previewColors.rateText }}>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: previewColors.rate }}
                  />
                  Rate {previewColors.rate}
                </span>
              </div>
            </div>

            {/* Curated Presets */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5B616A] mb-2">
                Accent Presets
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CHART_ACCENT_PRESETS.map((preset) => {
                  const selected = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeAccents({ ...preset.accents })}
                      aria-pressed={selected}
                      data-testid={`preset-${preset.id}`}
                      className={`text-left rounded-xl p-2.5 transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                        selected
                          ? 'bg-[#111315] text-white shadow-xs'
                          : 'bg-[#F6F6F3] text-[#111315] ring-1 ring-black/[0.06] hover:ring-black/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <span
                            className="w-3 h-3 rounded-full ring-1 ring-black/10"
                            style={{ backgroundColor: preset.accents.usage }}
                          />
                          <span
                            className="w-3 h-3 rounded-full ring-1 ring-black/10"
                            style={{ backgroundColor: preset.accents.paid }}
                          />
                          <span
                            className="w-3 h-3 rounded-full ring-1 ring-black/10"
                            style={{ backgroundColor: preset.accents.rate }}
                          />
                        </div>
                        {selected && <Check size={13} weight="bold" aria-hidden="true" />}
                      </div>
                      <div className="mt-1.5 text-xs font-semibold leading-tight">
                        {preset.name}
                      </div>
                      <div
                        className={`text-[10px] leading-tight mt-0.5 ${
                          selected ? 'text-white/75' : 'text-[#5B616A]'
                        }`}
                      >
                        {preset.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Accent Pickers */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5B616A] mb-2">
                Custom Accents
              </h3>
              <div className="space-y-2.5">
                {ACCENT_ROWS.map((row) => {
                  const currentHex = accents[row.key];
                  return (
                    <div
                      key={row.key}
                      className="rounded-xl p-3 bg-[#F6F6F3] border border-black/[0.05] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#111315]">{row.label}</div>
                        <div className="text-[11px] text-[#5B616A] leading-snug">
                          {row.description}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {ACCENT_SWATCHES[row.key].map((swatch) => {
                          const isSelected = currentHex.toUpperCase() === swatch.toUpperCase();
                          return (
                            <button
                              key={swatch}
                              type="button"
                              onClick={() => handleSetRoleColor(row.key, swatch)}
                              aria-label={`Set ${row.label} color to ${swatch}`}
                              aria-pressed={isSelected}
                              className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform duration-150 cursor-pointer ${
                                isSelected
                                  ? 'scale-110 ring-2 ring-offset-2 ring-[#111315]'
                                  : 'ring-1 ring-black/15 hover:scale-105'
                              }`}
                              style={{ backgroundColor: swatch }}
                            >
                              {isSelected && (
                                <Check size={11} weight="bold" className="text-white" />
                              )}
                            </button>
                          );
                        })}

                        <label
                          className="relative w-7 h-7 rounded-full border border-black/15 bg-white flex items-center justify-center overflow-hidden cursor-pointer ml-1 hover:border-black/35 transition-colors"
                          title={`Pick custom ${row.label} color`}
                        >
                          <span className="sr-only">Pick custom {row.label} color</span>
                          <span
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: currentHex }}
                          />
                          <input
                            type="color"
                            value={currentHex}
                            onChange={(e) => handleSetRoleColor(row.key, e.target.value)}
                            data-testid={`color-picker-${row.key}`}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-4 pt-4 border-t border-black/[0.06] flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={onResetAccents}
              disabled={isDefault}
              data-testid="settings-reset-accents"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B616A] hover:text-[#111315] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ArrowCounterClockwise size={14} weight="light" />
              Reset to Default
            </button>

            <PrimaryPillButton size="sm" onClick={onClose}>
              Done
            </PrimaryPillButton>
          </div>
        </BezelCard>
      </div>
    </div>
  );
}
