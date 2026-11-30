'use client';

import type { ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, children }: DialogProps) {
  if (!open) {
    return null;
  }
  return (
    <dialog
      open
      className="fixed inset-0 z-50 m-auto max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-brand-100 bg-white p-0 shadow-xl backdrop:bg-black/40"
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold text-brand-700">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-md px-3 text-base text-neutral-600 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Zavřít
          </button>
        </div>
        <div className="mt-2">{children}</div>
      </div>
    </dialog>
  );
}
