import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'info';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700',
  ok: 'bg-green-100 text-ok-600',
  warn: 'bg-amber-100 text-warn-600',
  bad: 'bg-red-100 text-bad-600',
  info: 'bg-blue-100 text-blue-700',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-sm font-medium ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}
