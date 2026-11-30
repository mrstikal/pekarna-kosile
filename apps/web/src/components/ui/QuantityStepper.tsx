'use client';

import type { KeyboardEvent } from 'react';

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  id?: string;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 2000,
  id,
  label,
  ariaLabel,
  disabled = false,
}: QuantityStepperProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      onChange(clamp(value + 1));
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      onChange(clamp(value - 1));
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      {label ? <span className="text-sm text-neutral-600">{label}</span> : null}
      <button
        type="button"
        aria-label="Ubrat"
        disabled={disabled}
        onClick={() => onChange(clamp(value - 1))}
        className="min-h-11 min-w-11 rounded-md border border-brand-500 bg-white text-lg font-semibold text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-40"
      >
        −
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        aria-label={ariaLabel}
        disabled={disabled}
        value={value}
        min={min}
        max={max}
        onChange={(event) => onChange(clamp(Number(event.target.value) || 0))}
        onKeyDown={handleKeyDown}
        className="min-h-11 w-20 rounded-md border border-neutral-300 bg-white px-2 text-center text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      />
      <button
        type="button"
        aria-label="Přidat"
        disabled={disabled}
        onClick={() => onChange(clamp(value + 1))}
        className="min-h-11 min-w-11 rounded-md border border-brand-500 bg-white text-lg font-semibold text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
