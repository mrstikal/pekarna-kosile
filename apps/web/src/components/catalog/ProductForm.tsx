'use client';

import type { ProductDefaultInput, ProductDto, ProductInput, RecipeLineInput } from '@bakery/contracts';
import { formatCzk, parseCzk } from '@bakery/domain';
import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Field, Input, Select, Textarea } from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/labels';
import type { RecipeComponentOption } from './RecipeLinesEditor';
import { RecipeLinesEditor } from './RecipeLinesEditor';
import { DefaultsGrid } from './DefaultsGrid';

const VAT_OPTIONS = [
  { value: 0, label: '0 %' },
  { value: 120, label: '12 %' },
  { value: 210, label: '21 %' },
];

interface FieldError {
  path: string;
  message: string;
}

interface ProductFormProps {
  product: ProductDto | null;
  waves: { id: string; name: string }[];
  programs: { id: string; name: string }[];
  ingredients: RecipeComponentOption[];
  intermediates: { id: string; code: string; name: string }[];
  saving: boolean;
  error: string | null;
  fieldErrors: FieldError[];
  onSubmit: (input: ProductInput) => void;
}

export function ProductForm({
  product,
  waves,
  programs,
  ingredients,
  intermediates,
  saving,
  error,
  fieldErrors,
  onSubmit,
}: ProductFormProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'BREAD' | 'ROLLS' | 'SWEET' | 'SEASONAL'>('ROLLS');
  const [description, setDescription] = useState('');
  const [weightG, setWeightG] = useState('1');
  const [price, setPrice] = useState('');
  const [vatPermille, setVatPermille] = useState<0 | 120 | 210>(120);
  const [bakeProgramId, setBakeProgramId] = useState('');
  const [piecesPerUnit, setPiecesPerUnit] = useState('1');
  const [laborSeconds, setLaborSeconds] = useState('0');
  const [prepLaborSeconds, setPrepLaborSeconds] = useState('0');
  const [prepDayBefore, setPrepDayBefore] = useState(false);
  const [isBasic, setIsBasic] = useState(false);
  const [fillUpAllowed, setFillUpAllowed] = useState(false);
  const [onlineReservable, setOnlineReservable] = useState(false);
  const [seasonFrom, setSeasonFrom] = useState('');
  const [seasonTo, setSeasonTo] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [lines, setLines] = useState<RecipeLineInput[]>([]);
  const [waveIds, setWaveIds] = useState<string[]>([]);
  const [defaults, setDefaults] = useState<ProductDefaultInput[]>([]);
  const [moneyError, setMoneyError] = useState<string | null>(null);
  const initializedFor = useRef<string | null>(null);

  useEffect(() => {
    const key = product?.id ?? 'new';
    if (initializedFor.current === key) {
      return;
    }
    initializedFor.current = key;
    setCode(product?.code ?? '');
    setName(product?.name ?? '');
    setCategory(product?.category ?? 'ROLLS');
    setDescription(product?.description ?? '');
    setWeightG(product ? String(product.weightG) : '1');
    setPrice(product ? (product.priceHalers / 100).toFixed(2).replace('.', ',') : '');
    setVatPermille((product?.vatPermille ?? 120) as 0 | 120 | 210);
    setBakeProgramId(product?.bakeProgramId ?? programs[0]?.id ?? '');
    setPiecesPerUnit(product ? String(product.piecesPerUnit) : '1');
    setLaborSeconds(product ? String(product.laborSeconds) : '0');
    setPrepLaborSeconds(product ? String(product.prepLaborSeconds) : '0');
    setPrepDayBefore(product?.prepDayBefore ?? false);
    setIsBasic(product?.isBasic ?? false);
    setFillUpAllowed(product?.fillUpAllowed ?? false);
    setOnlineReservable(product?.onlineReservable ?? false);
    setSeasonFrom(product?.seasonFrom ?? '');
    setSeasonTo(product?.seasonTo ?? '');
    setSortOrder(product ? String(product.sortOrder) : '0');
    setIsActive(product?.isActive ?? true);
    setLines(product?.lines.map((line) => ({ ...line })) ?? []);
    setWaveIds(product?.waveIds ?? []);
    setDefaults(product?.defaults.map((item) => ({ ...item })) ?? []);
    setMoneyError(null);
  }, [product, programs]);

  const toggleWave = (waveId: string, checked: boolean) => {
    setWaveIds((current) =>
      checked ? [...current, waveId] : current.filter((id) => id !== waveId),
    );
    if (!checked) {
      setDefaults((current) => current.filter((item) => item.waveId !== waveId));
    }
  };

  const submit = () => {
    let priceHalers: number;
    try {
      priceHalers = parseCzk(price);
    } catch {
      setMoneyError('Zadejte částku ve tvaru 12,50.');
      return;
    }
    if (priceHalers < 1) {
      setMoneyError('Cena musí být alespoň 0,01 Kč.');
      return;
    }
    setMoneyError(null);
    onSubmit({
      code: code.trim(),
      name: name.trim(),
      category,
      description: description.trim() === '' ? undefined : description.trim(),
      weightG: Number(weightG) || 1,
      priceHalers,
      vatPermille,
      bakeProgramId,
      piecesPerUnit: Number(piecesPerUnit) || 1,
      laborSeconds: Number(laborSeconds) || 0,
      prepLaborSeconds: Number(prepLaborSeconds) || 0,
      prepDayBefore,
      isBasic,
      fillUpAllowed,
      onlineReservable,
      seasonFrom: seasonFrom.trim() === '' ? null : seasonFrom.trim(),
      seasonTo: seasonTo.trim() === '' ? null : seasonTo.trim(),
      sortOrder: Number(sortOrder) || 0,
      isActive,
      lines,
      waveIds,
      defaults: defaults.filter((item) => waveIds.includes(item.waveId)),
    });
  };

  const selectedWaves = waves.filter((wave) => waveIds.includes(wave.id));

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Základní údaje</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Kód" htmlFor="product-code">
            <Input id="product-code" value={code} onChange={(event) => setCode(event.target.value)} />
          </Field>
          <Field label="Název" htmlFor="product-name">
            <Input id="product-name" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Kategorie" htmlFor="product-category">
            <Select
              id="product-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as typeof category)}
            >
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hmotnost (g)" htmlFor="product-weight">
            <Input
              id="product-weight"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={weightG}
              onChange={(event) => setWeightG(event.target.value)}
            />
          </Field>
        </div>
        <Field label="Popis" htmlFor="product-description">
          <Textarea
            id="product-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Výroba</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Program pečení" htmlFor="product-program">
            <Select
              id="product-program"
              value={bakeProgramId}
              onChange={(event) => setBakeProgramId(event.target.value)}
            >
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Kusů na jednotku" htmlFor="product-pieces">
            <Input
              id="product-pieces"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={piecesPerUnit}
              onChange={(event) => setPiecesPerUnit(event.target.value)}
            />
          </Field>
          <Field label="Pracnost (s/ks)" htmlFor="product-labor">
            <Input
              id="product-labor"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={laborSeconds}
              onChange={(event) => setLaborSeconds(event.target.value)}
            />
          </Field>
          <Field label="Pracnost přípravy (s/ks)" htmlFor="product-prep-labor">
            <Input
              id="product-prep-labor"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={prepLaborSeconds}
              onChange={(event) => setPrepLaborSeconds(event.target.value)}
            />
          </Field>
          <Field label="Řazení" htmlFor="product-sort">
            <Input
              id="product-sort"
              type="number"
              inputMode="numeric"
              step={1}
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox
              checked={prepDayBefore}
              onChange={(event) => setPrepDayBefore(event.target.checked)}
            />
            Příprava den předem
          </label>
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
            Aktivní
          </label>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-neutral-800">Vlny pečení</p>
          <div className="flex flex-wrap gap-4">
            {waves.map((wave) => (
              <label key={wave.id} className="flex min-h-11 items-center gap-2 text-base">
                <Checkbox
                  checked={waveIds.includes(wave.id)}
                  onChange={(event) => toggleWave(wave.id, event.target.checked)}
                />
                {wave.name}
              </label>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Prodej</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Prodejní cena (Kč)" htmlFor="product-price" error={moneyError}>
            <Input
              id="product-price"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field label="DPH" htmlFor="product-vat">
            <Select
              id="product-vat"
              value={String(vatPermille)}
              onChange={(event) =>
                setVatPermille(Number(event.target.value) as 0 | 120 | 210)
              }
            >
              {VAT_OPTIONS.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sezóna od (MM-DD)" htmlFor="product-season-from">
            <Input
              id="product-season-from"
              value={seasonFrom}
              placeholder="04-01"
              onChange={(event) => setSeasonFrom(event.target.value)}
            />
          </Field>
          <Field label="Sezóna do (MM-DD)" htmlFor="product-season-to">
            <Input
              id="product-season-to"
              value={seasonTo}
              placeholder="06-30"
              onChange={(event) => setSeasonTo(event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox checked={isBasic} onChange={(event) => setIsBasic(event.target.checked)} />
            Základní sortiment
          </label>
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox
              checked={fillUpAllowed}
              onChange={(event) => setFillUpAllowed(event.target.checked)}
            />
            Povolit doplnění
          </label>
          <label className="flex min-h-11 items-center gap-2 text-base">
            <Checkbox
              checked={onlineReservable}
              onChange={(event) => setOnlineReservable(event.target.checked)}
            />
            Online rezervace
          </label>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Receptura</h2>
        <RecipeLinesEditor
          lines={lines}
          ingredients={ingredients}
          intermediates={intermediates}
          onChange={setLines}
        />
        {product ? (
          <div className="space-y-1 text-base text-neutral-700">
            <p>Alergeny: {product.allergens.length > 0 ? product.allergens.join(', ') : 'žádné'}</p>
            <p>
              Materiálové náklady na kus: {formatCzk(Math.round(product.materialCostHalers))}
            </p>
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-brand-700">Výchozí plán pro pult</h2>
        <DefaultsGrid waves={selectedWaves} defaults={defaults} onChange={setDefaults} />
      </section>

      {fieldErrors.length > 0 ? (
        <ul className="space-y-1 text-sm text-bad-600">
          {fieldErrors.map((issue, index) => (
            <li key={`${issue.path}-${index}`}>
              {issue.path}: {issue.message}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="text-sm text-bad-600">{error}</p> : null}

      <div className="flex gap-2">
        <Button onClick={submit} loading={saving}>
          Uložit výrobek
        </Button>
      </div>
    </div>
  );
}
