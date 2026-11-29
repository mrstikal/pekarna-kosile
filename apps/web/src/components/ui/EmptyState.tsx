import type { ReactNode } from 'react';

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-brand-100 bg-white p-8 text-center">
      <p className="text-lg font-medium text-neutral-700">{title}</p>
      {children ? <div className="mt-2 text-base text-neutral-500">{children}</div> : null}
    </div>
  );
}
