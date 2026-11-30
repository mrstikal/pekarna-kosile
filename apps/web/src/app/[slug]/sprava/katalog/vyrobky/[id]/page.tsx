'use client';

import type { ProductInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Alert, PageHeader } from '@/components/ui';
import { ProductForm } from '@/components/catalog/ProductForm';
import { ApiError } from '@/lib/api';
import {
  useCatalogOperations,
  useCreateProduct,
  useIngredients,
  useIntermediates,
  useProductDetail,
  useUpdateProduct,
} from '@/lib/queries/admin-catalog';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'novy';
  const detail = useProductDetail(isNew ? '' : id);
  const ingredients = useIngredients();
  const intermediates = useIntermediates();
  const operations = useCatalogOperations();
  const create = useCreateProduct();
  const update = useUpdateProduct(isNew ? '' : id);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);

  const waves = useMemo(
    () => (operations.data?.waves ?? []).map((wave) => ({ id: wave.id, name: wave.name })),
    [operations.data],
  );
  const programs = useMemo(
    () =>
      (operations.data?.bakePrograms ?? []).map((program) => ({
        id: program.id,
        name: program.name,
      })),
    [operations.data],
  );
  const ingredientOptions = useMemo(
    () =>
      (ingredients.data ?? []).map((ingredient) => ({
        id: ingredient.id,
        code: ingredient.code,
        name: ingredient.name,
        unit: ingredient.unit,
      })),
    [ingredients.data],
  );
  const intermediateOptions = useMemo(
    () =>
      (intermediates.data ?? []).map((intermediate) => ({
        id: intermediate.id,
        code: intermediate.code,
        name: intermediate.name,
      })),
    [intermediates.data],
  );

  if (!isNew && !detail.data) {
    return detail.isError ? <Alert tone="bad">Výrobek se nepodařilo načíst.</Alert> : null;
  }

  if (!operations.data) {
    return null;
  }

  const submit = (input: ProductInput) => {
    setError(null);
    setIssues([]);
    const onSuccess = () => setNotice(isNew ? 'Výrobek uložen.' : 'Uloženo.');
    const onError = (err: unknown) => {
      if (err instanceof ApiError) {
        setError(err.message);
        if (Array.isArray(err.details)) {
          setIssues(
            err.details
              .filter(
                (item): item is { path: string; message: string } =>
                  typeof item === 'object' &&
                  item !== null &&
                  'message' in item &&
                  typeof (item as { message: unknown }).message === 'string',
              )
              .map((item) => ({
                path: typeof item.path === 'string' ? item.path : '',
                message: item.message,
              })),
          );
        }
        return;
      }
      setError('Uložení se nepodařilo.');
    };
    if (isNew) {
      create.mutate(input, { onSuccess, onError });
    } else {
      update.mutate(input, { onSuccess, onError });
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title={isNew ? 'Nový výrobek' : `Výrobek – ${detail.data?.name ?? ''}`} />
      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}
      <ProductForm
        product={isNew ? null : (detail.data ?? null)}
        waves={waves}
        programs={programs}
        ingredients={ingredientOptions}
        intermediates={intermediateOptions}
        saving={create.isPending || update.isPending}
        error={null}
        fieldErrors={issues}
        onSubmit={submit}
      />
    </div>
  );
}
