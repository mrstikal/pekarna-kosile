'use client';

import type { IngredientDto, IngredientInput } from '@bakery/contracts';
import { formatCzk, formatQuantity } from '@bakery/domain';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  PageHeader,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { IngredientForm } from '@/components/catalog/IngredientForm';
import { PriceChangeDialog } from '@/components/catalog/PriceChangeDialog';
import { ApiError } from '@/lib/api';
import {
  useAddIngredientPrice,
  useCreateIngredient,
  useIngredientDetail,
  useIngredients,
  useUpdateIngredient,
} from '@/lib/queries/admin-catalog';
import { useMeta } from '@/lib/queries/meta';

function unitPriceText(row: IngredientDto): string {
  const multiplier = row.unit === 'pcs' ? 1 : 1000;
  return formatCzk(Math.round(row.unitPriceHalers * multiplier));
}

export default function IngredientsPage() {
  const meta = useMeta();
  const ingredients = useIngredients();
  const [formTarget, setFormTarget] = useState<IngredientDto | 'new' | null>(null);
  const [priceId, setPriceId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);

  const create = useCreateIngredient();
  const update = useUpdateIngredient(
    formTarget !== null && formTarget !== 'new' ? formTarget.id : '',
  );
  const priceDetail = useIngredientDetail(priceId);
  const addPrice = useAddIngredientPrice(priceId);

  if (!meta.data) {
    return null;
  }

  const showError = (err: unknown, setter: (message: string) => void) =>
    setter(err instanceof ApiError ? err.message : 'Uložení se nepodařilo.');

  const openForm = (target: IngredientDto | 'new') => {
    setFormTarget(target);
    setFormError(null);
    setNotice(null);
  };

  const submitForm = (input: IngredientInput) => {
    setFormError(null);
    if (formTarget === 'new') {
      create.mutate(input, {
        onSuccess: () => {
          setFormTarget(null);
          setNotice('Surovina uložena.');
        },
        onError: (err) => showError(err, setFormError),
      });
      return;
    }
    if (formTarget) {
      update.mutate(input, {
        onSuccess: () => {
          setFormTarget(null);
          setNotice('Surovina uložena.');
        },
        onError: (err) => showError(err, setFormError),
      });
    }
  };

  const priceIngredient =
    priceDetail.data && priceDetail.data.id === priceId ? priceDetail.data : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Suroviny"
        actions={<Button onClick={() => openForm('new')}>Nová surovina</Button>}
      />

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {ingredients.isError ? <Alert tone="bad">Suroviny se nepodařilo načíst.</Alert> : null}
      {priceError ? <Alert tone="bad">{priceError}</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Kód</TH>
              <TH>Název</TH>
              <TH>Jednotka</TH>
              <TH className="text-right">Balení</TH>
              <TH className="text-right">Cena balení</TH>
              <TH className="text-right">Cena za jednotku</TH>
              <TH className="text-right">Pojistná zásoba</TH>
              <TH>Alergeny</TH>
              <TH>Nakupuje se</TH>
              <TH>Aktivní</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {(ingredients.data ?? []).map((row) => (
              <TR key={row.id}>
                <TD className="whitespace-nowrap">{row.code}</TD>
                <TD>{row.name}</TD>
                <TD>{row.unit}</TD>
                <TD className="text-right tabular-nums">{formatQuantity(row.packSize, row.unit)}</TD>
                <TD className="text-right">
                  <span className="tabular-nums">{formatCzk(row.packPriceHalers)}</span>
                </TD>
                <TD className="text-right tabular-nums">{unitPriceText(row)}</TD>
                <TD className="text-right tabular-nums">
                  {formatQuantity(row.safetyStock, row.unit)}
                </TD>
                <TD>{row.allergens.length > 0 ? row.allergens.join(', ') : '–'}</TD>
                <TD>{row.isPurchased ? 'Ano' : 'Ne'}</TD>
                <TD>
                  <Badge tone={row.isActive ? 'ok' : 'neutral'}>{row.isActive ? 'Ano' : 'Ne'}</Badge>
                </TD>
                <TD>
                  <span className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => openForm(row)}>
                      Upravit
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPriceError(null);
                        setNotice(null);
                        setPriceId(row.id);
                      }}
                    >
                      Změnit cenu
                    </Button>
                  </span>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <IngredientForm
        open={formTarget !== null}
        ingredient={formTarget !== null && formTarget !== 'new' ? formTarget : null}
        saving={create.isPending || update.isPending}
        error={formError}
        onClose={() => setFormTarget(null)}
        onSubmit={submitForm}
      />

      <PriceChangeDialog
        open={priceIngredient !== null}
        ingredient={priceIngredient}
        today={meta.data.now.date}
        saving={addPrice.isPending}
        error={priceError}
        onClose={() => setPriceId('')}
        onSubmit={(input) => {
          setPriceError(null);
          addPrice.mutate(input, {
            onSuccess: () => {
              setPriceId('');
              setNotice('Cena byla změněna.');
            },
            onError: (err) => showError(err, setPriceError),
          });
        }}
      />
    </div>
  );
}
