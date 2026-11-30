'use client';

import type { PricingSimulationDto } from '@bakery/contracts';
import { formatCzk, parseCzk } from '@bakery/domain';
import { useEffect, useState } from 'react';
import { Button, Field, Input, Select, Table, TBody, TD, TH, THead, TR } from '@/components/ui';

interface SimulationTabProps {
  ingredients: { id: string; name: string }[];
  simulating: boolean;
  error: string | null;
  result: PricingSimulationDto | undefined;
  onSimulate: (ingredientId: string, packPriceHalers: number) => void;
}

export function SimulationTab({
  ingredients,
  simulating,
  error,
  result,
  onSimulate,
}: SimulationTabProps) {
  const [ingredientId, setIngredientId] = useState('');
  const [price, setPrice] = useState('');
  const [moneyError, setMoneyError] = useState<string | null>(null);

  useEffect(() => {
    if (ingredientId === '' && ingredients.length > 0) {
      setIngredientId(ingredients[0].id);
    }
  }, [ingredients, ingredientId]);

  const submit = () => {
    if (ingredientId === '') {
      return;
    }
    let halers: number;
    try {
      halers = parseCzk(price);
    } catch {
      setMoneyError('Zadejte částku ve tvaru 12,50.');
      return;
    }
    setMoneyError(null);
    onSimulate(ingredientId, halers);
  };

  const changed = result
    ? result.products.filter(
        (row) => row.current.materialHalers !== row.simulated.materialHalers,
      )
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Surovina" htmlFor="simulation-ingredient">
          <Select
            id="simulation-ingredient"
            value={ingredientId}
            onChange={(event) => setIngredientId(event.target.value)}
            className="w-64"
          >
            {ingredients.map((ingredient) => (
              <option key={ingredient.id} value={ingredient.id}>
                {ingredient.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nová cena balení" htmlFor="simulation-price" error={moneyError}>
          <Input
            id="simulation-price"
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className="w-40"
          />
        </Field>
        <Button onClick={submit} loading={simulating}>
          Spočítat
        </Button>
      </div>

      {error ? <p className="text-sm text-bad-600">{error}</p> : null}

      {result ? (
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Výrobek</TH>
                <TH>Marže nyní → po změně</TH>
                <TH>Doporučená cena nyní → po změně</TH>
              </TR>
            </THead>
            <TBody>
              {changed.map((row) => (
                <TR key={row.productId}>
                  <TD>{row.name}</TD>
                  <TD className="tabular-nums">
                    {(row.current.marginPermille / 10).toFixed(1)} % →{' '}
                    {(row.simulated.marginPermille / 10).toFixed(1)} %
                  </TD>
                  <TD className="tabular-nums">
                    {formatCzk(row.current.recommendedPriceHalers)} →{' '}
                    {formatCzk(row.simulated.recommendedPriceHalers)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {changed.length === 0 ? (
            <p className="p-4 text-base text-neutral-600">Cena nezmění materiál žádného výrobku.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
