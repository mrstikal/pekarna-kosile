'use client';

import { monthOf, previousMonth } from '@bakery/domain';
import { useEffect, useMemo, useState } from 'react';
import { Alert, PageHeader, Tabs } from '@/components/ui';
import { RequireRole } from '@/components/auth/RequireRole';
import { OverheadsTab } from '@/components/costing/OverheadsTab';
import { PricingTab } from '@/components/costing/PricingTab';
import { SimulationTab } from '@/components/costing/SimulationTab';
import { ApiError } from '@/lib/api';
import { useIngredients } from '@/lib/queries/admin-catalog';
import {
  useApplyPrice,
  useOverheads,
  usePricing,
  usePricingSimulation,
  useSaveOverheads,
} from '@/lib/queries/costing';
import { useMeta } from '@/lib/queries/meta';

const TABS = [
  { id: 'rezie', label: 'Režie' },
  { id: 'kalkulace', label: 'Kalkulace' },
  { id: 'simulace', label: 'Simulace' },
];

function CostsContent() {
  const meta = useMeta();
  const [tab, setTab] = useState('rezie');
  const [month, setMonth] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const months = useMemo(() => {
    if (!meta.data) {
      return [];
    }
    const list: string[] = [];
    let current = monthOf(meta.data.now.date);
    for (let index = 0; index < 6; index += 1) {
      list.push(current);
      current = previousMonth(current);
    }
    return list;
  }, [meta.data]);

  useEffect(() => {
    if (month === '' && months.length > 0) {
      setMonth(months[0]);
    }
  }, [month, months]);

  const overheads = useOverheads(month);
  const saveOverheads = useSaveOverheads(month);
  const pricing = usePricing();
  const ingredients = useIngredients();
  const simulation = usePricingSimulation();
  const applyPrice = useApplyPrice();

  const showError = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : 'Operaci se nepodařilo provést.');

  return (
    <div className="space-y-4">
      <PageHeader title="Náklady a ceny" />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}
      {pricing.isError ? <Alert tone="bad">Kalkulace se nepodařilo načíst.</Alert> : null}

      {tab === 'rezie' ? (
        <OverheadsTab
          months={months}
          month={month}
          onMonthChange={(next) => {
            setMonth(next);
            setError(null);
            setNotice(null);
          }}
          data={overheads.data}
          saving={saveOverheads.isPending}
          error={null}
          onSave={(input) => {
            setError(null);
            setNotice(null);
            saveOverheads.mutate(input, {
              onSuccess: () => setNotice('Režie uložena.'),
              onError: showError,
            });
          }}
        />
      ) : null}

      {tab === 'kalkulace' ? (
        <PricingTab
          pricing={pricing.data}
          applying={applyPrice.isPending}
          error={null}
          onApply={(productId, priceHalers) => {
            setError(null);
            setNotice(null);
            applyPrice.mutate(
              { productId, input: { priceHalers } },
              {
                onSuccess: () => setNotice('Cena výrobku byla změněna.'),
                onError: showError,
              },
            );
          }}
        />
      ) : null}

      {tab === 'simulace' ? (
        <SimulationTab
          ingredients={(ingredients.data ?? []).map((row) => ({ id: row.id, name: row.name }))}
          simulating={simulation.isPending}
          error={null}
          result={simulation.data}
          onSimulate={(ingredientId, packPriceHalers) => {
            setError(null);
            simulation.mutate(
              { ingredients: [{ ingredientId, packPriceHalers }] },
              { onError: showError },
            );
          }}
        />
      ) : null}
    </div>
  );
}

export default function CostsPage() {
  return (
    <RequireRole roles={['OWNER']}>
      <CostsContent />
    </RequireRole>
  );
}
