import React from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-[2px]"
        onClick={busy ? undefined : onCancel}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              tone === 'danger'
                ? 'bg-red-950/60 border border-red-800/60 text-red-400'
                : 'bg-[#FF5A1F]/15 border border-[#FF5A1F]/30 text-[#FF5A1F]'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="space-y-1.5">
            <h2 id="confirm-dialog-title" className="text-base font-semibold text-white">
              {title}
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{description}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#26262C]">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-[#D4D4D8] transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5" />
            <span>{cancelLabel}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-[#FF5A1F] hover:bg-[#FF7340] text-black'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{busy ? 'Processando...' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
