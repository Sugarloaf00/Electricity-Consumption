import React, { useEffect } from 'react';
import { WarningCircle, X } from '@phosphor-icons/react';
import { BezelCard, PrimaryPillButton } from './BezelCard';

export interface ConfirmDialogState {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  variant?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
}

interface ConfirmActionModalProps {
  dialog: ConfirmDialogState | null;
  busy?: boolean;
  onClose: () => void;
}

export function ConfirmActionModal({
  dialog,
  busy = false,
  onClose,
}: ConfirmActionModalProps) {
  useEffect(() => {
    if (!dialog) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [dialog, busy, onClose]);

  if (!dialog) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-md animate-soft-reveal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md">
        <BezelCard innerClassName="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  dialog.variant === 'danger'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <WarningCircle size={22} weight="light" />
              </div>
              <h2
                id="confirm-modal-title"
                className="text-lg font-display font-semibold text-[#111315] dark:text-[#F4F5F7]"
              >
                {dialog.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Close confirmation dialog"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#5B616A] hover:text-[#111315] hover:bg-black/[0.05] dark:text-[#949BA6] dark:hover:text-[#F4F5F7] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X size={18} weight="light" />
            </button>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#4B525B] dark:text-[#B4BAC4]">
            {dialog.description}
          </p>

          {dialog.details && dialog.details.length > 0 && (
            <ul className="mt-4 space-y-1.5 border-t border-black/[0.06] dark:border-white/[0.08] pt-3.5 text-xs text-[#5B616A] dark:text-[#949BA6]">
              {dialog.details.map((line, idx) => (
                <li key={idx} className="font-mono tabular-nums">
                  {line}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 flex items-center justify-end gap-3">
            <PrimaryPillButton variant="secondary" size="sm" onClick={onClose} disabled={busy}>
              Cancel
            </PrimaryPillButton>
            <PrimaryPillButton
              variant={dialog.variant === 'danger' ? 'danger' : 'primary'}
              size="sm"
              disabled={busy}
              onClick={() => dialog.onConfirm()}
            >
              {busy ? 'Working...' : dialog.confirmLabel}
            </PrimaryPillButton>
          </div>
        </BezelCard>
      </div>
    </div>
  );
}
