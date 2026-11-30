'use client';

import type { IngredientDto, IngredientInput } from '@bakery/contracts';
import { ALLERGENS, formatQuantity, parseCzk } from '@bakery/domain';
import { useEffect, useState } from 'react';
import { Button, Checkbox, Dialog, Field, Input, Select } from '@/components/ui';

const STORAGE_LABELS: Record<string, string> = {
  DRY: 'Suché',
  CHILLED: 'Chlazené',
  FROZEN: 'Mražené',
};

export function halersToInput(halers: number): string {
  return (halers / 100).toFixed(2).replace('.', ',');
}

interface IngredientFormProps {
  open: boolean;
  ingredient: IngredientDto | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: IngredientInput) => void;
}

export function IngredientForm({
  open,
  ingredient,
  saving,
  error,
  onClose,
  onSubmit,
}: IngredientFormProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<'g' | 'ml' | 'pcs'>('g');
  const [packSize, setPackSize] = useState('');
  const [price, setPrice] = useState('');
  const [minOrderPacks, setMinOrderPacks] = useState('1');
  const [safetyStock, setSafetyStock] = useState('0');
  const [allergens, setAllergens] = useState<number[]>([]);
  const [storage, setStorage] = useState<'DRY' | 'CHILLED' | 'FROZEN'>('DRY');
  const [isPurchased, setIsPurchased] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [moneyError, setMoneyError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setCode(ingredient?.code ?? '');
    setName(ingredient?.name ?? '');
    setUnit(ingredient?.unit ?? 'g');
    setPackSize(ingredient ? String(ingredient.packSize) : '');
    setPrice(ingredient ? halersToInput(ingredient.packPriceHalers) : '');
    setMinOrderPacks(ingredient ? String(ingredient.minOrderPacks) : '1');
    setSafetyStock(ingredient ? String(ingredient.safetyStock) : '0');
    setAllergens(ingredient?.allergens ?? []);
    setStorage(ingredient?.storage ?? 'DRY');
    setIsPurchased(ingredient?.isPurchased ?? true);
    setIsActive(ingredient?.isActive ?? true);
    setMoneyError(null);
  }, [open, ingredient]);

  const submit = () => {
    let packPriceHalers: number;
    try {
      packPriceHalers = parseCzk(price);
    } catch {
      setMoneyError('Zadejte částku ve tvaru 12,50.');
      return;
    }
    setMoneyError(null);
    onSubmit({
      code: code.trim(),
      name: name.trim(),
      unit,
      packSize: Number(packSize) || 0,
      packPriceHalers,
      minOrderPacks: Number(minOrderPacks) || 1,
      safetyStock: Number(safetyStock) || 0,
      allergens: [...allergens].sort((a, b) => a - b),
      storage,
      isPurchased,
      isActive,
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={ingredient ? `Upravit surovinu – ${ingredient.name}` : 'Nová surovina'}
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kód" htmlFor="ingredient-code">
            <Input
              id="ingredient-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </Field>
          <Field label="Název" htmlFor="ingredient-name">
            <Input
              id="ingredient-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Jednotka" htmlFor="ingredient-unit" hint="Jednotku nelze po uložení změnit.">
            <Select
              id="ingredient-unit"
              value={unit}
              disabled={ingredient !== null}
              onChange={(event) => setUnit(event.target.value as 'g' | 'ml' | 'pcs')}
            >
              <option value="g">g</option>
              <option value="ml">ml</option>
              <option value="pcs">ks</option>
            </Select>
          </Field>
          <Field
            label="Velikost balení"
            htmlFor="ingredient-pack-size"
            hint={packSize ? formatQuantity(Number(packSize) || 0, unit) : `v ${unit}`}
          >
            <Input
              id="ingredient-pack-size"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={packSize}
              onChange={(event) => setPackSize(event.target.value)}
            />
          </Field>
          <Field label="Cena balení (Kč)" htmlFor="ingredient-price" error={moneyError}>
            <Input
              id="ingredient-price"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field label="Minimální počet balení" htmlFor="ingredient-min-packs">
            <Input
              id="ingredient-min-packs"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={minOrderPacks}
              onChange={(event) => setMinOrderPacks(event.target.value)}
            />
          </Field>
          <Field label="Pojistná zásoba" htmlFor="ingredient-safety" hint={`v ${unit}`}>
            <Input
              id="ingredient-safety"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={safetyStock}
              onChange={(event) => setSafetyStock(event.target.value)}
            />
          </Field>
          <Field label="Skladování" htmlFor="ingredient-storage">
            <Select
              id="ingredient-storage"
              value={storage}
              onChange={(event) => setStorage(event.target.value as typeof storage)}
            >
              {Object.entries(STORAGE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-medium text-neutral-800">Alergeny</p>
          <div className="grid gap-1 sm:grid-cols-2">
            {ALLERGENS.map((allergen) => (
              <label key={allergen.code} className="flex min-h-11 items-center gap-2 text-base">
                <Checkbox
                  checked={allergens.includes(allergen.code)}
                  onChange={(event) =>
                    setAllergens((current) =>
                      event.target.checked
                        ? [...current, allergen.code]
                        : current.filter((code) => code !== allergen.code),
                    )
                  }
                />
                {allergen.code}. {allergen.name}
              </label>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox
              checked={isPurchased}
              onChange={(event) => setIsPurchased(event.target.checked)}
            />
            Nakupuje se
          </label>
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            Aktivní
          </label>
        </div>

        {error ? <p className="text-sm text-bad-600">{error}</p> : null}

        <div className="flex gap-2 pt-2">
          <Button onClick={submit} loading={saving}>
            Uložit surovinu
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Zpět
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
