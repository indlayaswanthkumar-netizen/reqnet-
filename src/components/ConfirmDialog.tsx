import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  withNotes?: boolean;
  notesLabel?: string;
  notesPlaceholder?: string;
  busy?: boolean;
  onConfirm: (notes: string) => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = 'primary',
  withNotes = false,
  notesLabel = 'Reviewer Notes',
  notesPlaceholder = 'Enter operational confirmation notes...',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [notes, setNotes] = useState('');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                tone === 'danger' ? 'text-red-400' : 'text-amber-400'
              }`}
            />
            <div>
              <h3 id="confirm-dialog-title" className="text-base font-semibold text-white">
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {withNotes && (
          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-300">{notesLabel}</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder={notesPlaceholder}
              className="mt-1.5 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-md border border-[#1E3252] bg-[#132038] px-4 py-2 text-sm font-medium text-slate-200 hover:bg-[#192A47] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onConfirm(notes);
              setNotes('');
            }}
            className={`rounded-md px-4 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-cyan-600 hover:bg-cyan-500'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
