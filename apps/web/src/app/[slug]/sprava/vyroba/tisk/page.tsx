'use client';

import { formatDateCs } from '@bakery/domain';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo } from 'react';
import { Button } from '@/components/ui';
import { PlanItemsTable } from '@/components/production/PlanItemsTable';
import { TaskList } from '@/components/production/TaskList';
import { useMeta } from '@/lib/queries/meta';
import { usePlan } from '@/lib/queries/plans';

function PrintContent() {
  const search = useSearchParams();
  const meta = useMeta();
  const date = search.get('date') ?? meta.data?.now.date ?? '';
  const plan = usePlan(date);
  const waves = useMemo(
    () => (meta.data?.waves ?? []).map((wave) => ({ id: wave.id, name: wave.name })),
    [meta.data],
  );

  if (!date || !plan.data) {
    return null;
  }

  return (
    <div className="space-y-6 bg-white p-4 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold">Plán výroby – {formatDateCs(date)}</h1>
        <Button onClick={() => window.print()}>Tisk</Button>
      </div>
      <h1 className="hidden text-2xl font-semibold print:block">
        Plán výroby – {formatDateCs(date)}
      </h1>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-brand-700">Položky</h2>
        <PlanItemsTable items={plan.data.items} waves={waves} />
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-brand-700">Úkoly</h2>
        <TaskList tasks={plan.data.tasks} waves={waves} readOnly />
      </section>
    </div>
  );
}

export default function ProductionPrintPage() {
  return (
    <Suspense fallback={null}>
      <PrintContent />
    </Suspense>
  );
}
