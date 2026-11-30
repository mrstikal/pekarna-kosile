'use client';

import type { IntermediateInput, RecipeLineInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Field,
  Input,
  PageHeader,
  Select,
} from '@/components/ui';
import { RecipeLinesEditor } from '@/components/catalog/RecipeLinesEditor';
import { ApiError } from '@/lib/api';
import {
  useCatalogOperations,
  useCreateIntermediate,
  useIngredients,
  useIntermediateDetail,
  useIntermediates,
  useUpdateIntermediate,
} from '@/lib/queries/admin-catalog';

const KIND_OPTIONS = [
  { value: 'DOUGH', label: 'Těsto' },
  { value: 'FILLING', label: 'Náplň' },
  { value: 'TOPPING', label: 'Posyp' },
  { value: 'STARTER', label: 'Kvas' },
];

export default function IntermediateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'novy';
  const detail = useIntermediateDetail(isNew ? '' : id);
  const ingredients = useIngredients();
  const intermediates = useIntermediates();
  const operations = useCatalogOperations();
  const create = useCreateIntermediate();
  const update = useUpdateIntermediate(isNew ? '' : id);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'DOUGH' | 'FILLING' | 'TOPPING' | 'STARTER'>('DOUGH');
  const [yieldG, setYieldG] = useState('1000');
  const [mixerResourceId, setMixerResourceId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [lines, setLines] = useState<RecipeLineInput[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);
  const initializedFor = useRef<string | null>(null);

  useEffect(() => {
    const key = isNew ? 'novy' : detail.data?.id;
    if (!key || initializedFor.current === key) {
      return;
    }
    initializedFor.current = key;
    if (isNew) {
      setCode('');
      setName('');
      setKind('DOUGH');
      setYieldG('1000');
      setMixerResourceId('');
      setIsActive(true);
      setLines([]);
      return;
    }
    if (!detail.data) {
      return;
    }
    setCode(detail.data.code);
    setName(detail.data.name);
    setKind(detail.data.kind);
    setYieldG(String(detail.data.yieldG));
    setMixerResourceId(detail.data.mixerResourceId ?? '');
    setIsActive(detail.data.isActive);
    setLines(
      detail.data.lines.map((line) => ({
        componentType: line.componentType,
        componentId: line.componentId,
        quantity: line.quantity,
      })),
    );
  }, [detail.data, isNew]);

  if (!isNew && !detail.data) {
    return detail.isError ? <Alert tone="bad">Polotovar se nepodařilo načíst.</Alert> : null;
  }

  const mixers = (operations.data?.resources ?? []).filter((resource) => resource.kind === 'MIXER');

  const submit = () => {
    setError(null);
    setIssues([]);
    const input: IntermediateInput = {
      code: code.trim(),
      name: name.trim(),
      kind,
      yieldG: Number(yieldG) || 0,
      mixerResourceId: mixerResourceId === '' ? null : mixerResourceId,
      isActive,
      lines,
    };
    const onSuccess = () => {
      setNotice('Uloženo.');
      if (isNew) {
        setNotice('Polotovar uložen.');
      }
    };
    const onError = (err: unknown) => {
      if (err instanceof ApiError) {
        setError(err.message);
        const details = err.details;
        if (Array.isArray(details)) {
          setIssues(
            details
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
      <PageHeader title={isNew ? 'Nový polotovar' : `Polotovar – ${detail.data?.name ?? ''}`} />

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kód" htmlFor="intermediate-code">
          <Input
            id="intermediate-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        <Field label="Název" htmlFor="intermediate-name">
          <Input
            id="intermediate-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Druh" htmlFor="intermediate-kind">
          <Select
            id="intermediate-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Výtěžnost (g)" htmlFor="intermediate-yield">
          <Input
            id="intermediate-yield"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={yieldG}
            onChange={(event) => setYieldG(event.target.value)}
          />
        </Field>
        <Field label="Hnětač" htmlFor="intermediate-mixer">
          <Select
            id="intermediate-mixer"
            value={mixerResourceId}
            onChange={(event) => setMixerResourceId(event.target.value)}
          >
            <option value="">Bez hnětače</option>
            {mixers.map((mixer) => (
              <option key={mixer.id} value={mixer.id}>
                {mixer.name}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex min-h-11 items-center gap-2 self-end text-base">
          <Checkbox checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          Aktivní
        </label>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-brand-700">Receptura</h2>
        <RecipeLinesEditor
          lines={lines}
          ingredients={ingredients.data ?? []}
          intermediates={intermediates.data ?? []}
          onChange={setLines}
        />
      </section>

      {issues.length > 0 ? (
        <ul className="space-y-1 text-sm text-bad-600">
          {issues.map((issue, index) => (
            <li key={`${issue.path}-${index}`}>
              {issue.path}: {issue.message}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex gap-2">
        <Button onClick={submit} loading={create.isPending || update.isPending}>
          Uložit polotovar
        </Button>
      </div>
    </div>
  );
}
