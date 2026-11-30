'use client';

import type { OverheadCategory, OverheadInput, OverheadMonthDto } from '@bakery/contracts';
import { parseCzk } from '@bakery/domain';
import { useEffect, useState } from 'react';
import { Button, Field, Input, Select } from '@/components/ui';

const CATEGORIES: { key: OverheadCategory; label: string }[] = [
  { key: 'WAGES', label: 'Mzdy včetně odvodů' },
  { key: 'OWNER_WAGE', label: 'Kalkulační mzda majitele' },
  { key: 'ENERGY', label: 'Energie' },
  { key: 'LEASING', label: 'Leasing' },
  { key: 'RENT', label: 'Nájem' },
  { key: 'OTHER', label: 'Ostatní' },
];

interface OverheadsTabProps {
  months: string[];
  month: string;
  onMonthChange: (month: string) => void;
  data: OverheadMonthDto | undefined;
  saving: boolean;
  error: string | null;
  onSave: (input: OverheadInput) => void;
}

function toInput(halers: number): string {
  return (halers / 100).toFixed(2).replace('.', ',');
}

export function OverheadsTab({
  months,
  month,
  onMonthChange,
  data,
  saving,
  error,
  onSave,
}: OverheadsTabProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [moneyError, setMoneyError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || data.month !== month) {
      return;
    }
    const next: Record<string, string> = {};
    for (const category of CATEGORIES) {
      const entry = data.entries.find((item) => item.category === category.key);
      next[category.key] = entry ? toInput(entry.amountHalers) : '0,00';
    }
    setValues(next);
    setMoneyError(null);
  }, [data, month]);

  const submit = () => {
    try {
      onSave({
        entries: CATEGORIES.map((category) => ({
          category: category.key,
          amountHalers: parseCzk(values[category.key] ?? '0'),
        })),
      });
      setMoneyError(null);
    } catch {
      setMoneyError('Zadejte částku ve tvaru 12,50.');
    }
  };

  return (
    <div className="space-y-4">
      <Field label="Měsíc" htmlFor="overhead-month">
        <Select
          id="overhead-month"
          value={month}
          onChange={(event) => onMonthChange(event.target.value)}
          className="w-48"
        >
          {months.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-3 sm:grid-cols-3">
        {CATEGORIES.map((category) => (
          <Field key={category.key} label={category.label} htmlFor={`overhead-${category.key}`}>
            <Input
              id={`overhead-${category.key}`}
              inputMode="decimal"
              value={values[category.key] ?? ''}
              onChange={(event) =>
                setValues((current) => ({ ...current, [category.key]: event.target.value }))
              }
            />
          </Field>
        ))}
      </div>

      {moneyError ? <p className="text-sm text-bad-600">{moneyError}</p> : null}
      {error ? <p className="text-sm text-bad-600">{error}</p> : null}

      <Button onClick={submit} loading={saving} disabled={!data}>
        Uložit
      </Button>
    </div>
  );
}
