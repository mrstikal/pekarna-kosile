import type { ReactNode } from 'react';
import type { Tone } from './Badge';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'border-neutral-300 bg-neutral-50 text-neutral-800',
  ok: 'border-green-300 bg-green-50 text-ok-600',
  warn: 'border-amber-300 bg-amber-50 text-warn-600',
  bad: 'border-red-300 bg-red-50 text-bad-600',
  info: 'border-blue-300 bg-blue-50 text-blue-800',
};

export function Alert({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div role="alert" className={`rounded-md border px-4 py-3 text-base ${TONE_CLASSES[tone]}`}>
      {children}
    </div>
  );
}
