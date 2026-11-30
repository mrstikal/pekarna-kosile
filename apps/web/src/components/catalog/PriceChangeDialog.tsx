'use client';

import type { IngredientDetailDto, IngredientPriceInput } from '@bakery/contracts';
import { formatCzk, formatDateCs, parseCzk } from '@bakery/domain';
import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Field, Input } from '@/components/ui';

interface PriceChangeDialogProps {
  open: boolean;
  ingredient: IngredientDetailDto | null;
  today: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: IngredientPriceInput) => void;
}

export function PriceChangeDialog({
  open,
  ingredient,
  today,
  saving,
  error,
  onClose,
  onSubmit,
}: PriceChangeDialogProps) {
  const [price, setPrice] = useState('');
  const [validFrom, setValidFrom] = useState(today);
  const [moneyError, setMoneyError] = useState<string | null>(null);
  const [priceDirty, setPriceDirty] = useState(false);
  const initializedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKey.current = null;
      setPriceDirty(false);
      return;
    }
    const key = `${ingredient?.id ?? ''}|${today}`;
    const stored = ingredient
      ? (ingredient.packPriceHalers / 100).toFixed(2).replace('.', ',')
      : '';
    if (initializedKey.current !== key) {
      initializedKey.current = key;
      setPrice(stored);
      setValidFrom(today);
      setMoneyError(null);
      setPriceDirty(false);
      return;
    }
    if (!priceDirty) {
      setPrice(stored);
    }
  }, [open, ingredient, today, priceDirty]);

  const submit = () => {
    let packPriceHalers: number;
    try {
      packPriceHalers = parseCzk(price);
    } catch {
      setMoneyError('Zadejte částku ve tvaru 12,50.');
      return;
    }
    setMoneyError(null);
    onSubmit({ packPriceHalers, validFrom });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={ingredient ? `Změnit cenu – ${ingredient.name}` : 'Změnit cenu'}
    >
      <div className="space-y-3">
        <Field label="Nová cena balení" htmlFor="price-new" error={moneyError}>
          <Input
            id="price-new"
            inputMode="decimal"
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              setPriceDirty(true);
            }}
          />
        </Field>
        <Field label="Platí od" htmlFor="price-valid-from">
          <Input
            id="price-valid-from"
            type="date"
            value={validFrom}
            max={today}
            onChange={(event) => setValidFrom(event.target.value)}
          />
        </Field>

        <div className="space-y-1">
          <p className="text-sm font-medium text-neutral-800">Historie cen</p>
          <ul className="max-h-48 space-y-1 overflow-auto text-base">
            {(ingredient?.history ?? []).map((entry) => (
              <li key={entry.validFrom} className="flex justify-between gap-4">
                <span>{formatDateCs(entry.validFrom)}</span>
                <span className="tabular-nums">{formatCzk(entry.packPriceHalers)}</span>
              </li>
            ))}
            {ingredient && ingredient.history.length === 0 ? (
              <li className="text-neutral-600">Zatím žádná historie.</li>
            ) : null}
          </ul>
        </div>

        {error ? <p className="text-sm text-bad-600">{error}</p> : null}

        <div className="flex gap-2 pt-2">
          <Button onClick={submit} loading={saving}>
            Uložit cenu
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Zpět
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
