'use client';

import type { StockLevelDto } from '@bakery/contracts';
import { formatDateShortCs, formatMinute, formatQuantity, toBusinessMoment } from '@bakery/domain';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Tabs,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { MOVEMENT_TYPE_LABELS } from '@/lib/labels';
import {
  useAdjustStock,
  useStock,
  useStockMovements,
  useWriteOffStock,
} from '@/lib/queries/stock';

const TABS = [
  { id: 'stav', label: 'Stav' },
  { id: 'pohyby', label: 'Pohyby' },
];

const UNBOUNDED_FROM = '2000-01-01';
const UNBOUNDED_TO = '2099-12-31';

function unitLabel(unit: 'g' | 'ml' | 'pcs'): string {
  return unit === 'pcs' ? 'ks' : unit;
}

function signedQuantity(quantity: number, unit: 'g' | 'ml' | 'pcs'): string {
  const sign = quantity > 0 ? '+' : quantity < 0 ? '−' : '';
  return `${sign}${formatQuantity(Math.abs(quantity), unit)}`;
}

export default function StockPage() {
  const [tab, setTab] = useState('stav');
  const stock = useStock();
  const adjust = useAdjustStock();
  const writeOff = useWriteOffStock();

  const [adjustTarget, setAdjustTarget] = useState<StockLevelDto | null>(null);
  const [writeOffTarget, setWriteOffTarget] = useState<StockLevelDto | null>(null);
  const [counted, setCounted] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [writeQty, setWriteQty] = useState('');
  const [writeReason, setWriteReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [ingredientFilter, setIngredientFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const movements = useStockMovements({
    ingredientId: ingredientFilter || undefined,
    from: from || UNBOUNDED_FROM,
    to: to || UNBOUNDED_TO,
  });

  const purchased = (stock.data ?? []).filter((row) => row.isPurchased);
  const showError = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : 'Operaci se nepodařilo uložit.');

  const openAdjust = (row: StockLevelDto) => {
    setAdjustTarget(row);
    setCounted('');
    setAdjustNote('');
    setNotice(null);
    setError(null);
  };

  const openWriteOff = (row: StockLevelDto) => {
    setWriteOffTarget(row);
    setWriteQty('');
    setWriteReason('');
    setNotice(null);
    setError(null);
  };

  const saveAdjust = () => {
    if (!adjustTarget) {
      return;
    }
    if (counted.trim() === '') {
      setError('Zadejte napočítaný stav.');
      return;
    }
    setError(null);
    adjust.mutate(
      {
        ingredientId: adjustTarget.ingredientId,
        countedQty: Number(counted),
        note: adjustNote.trim() === '' ? undefined : adjustNote.trim(),
      },
      {
        onSuccess: () => {
          setAdjustTarget(null);
          setNotice('Inventura uložena.');
        },
        onError: showError,
      },
    );
  };

  const saveWriteOff = () => {
    if (!writeOffTarget) {
      return;
    }
    if (Number(writeQty) <= 0) {
      setError('Zadejte množství odpisované suroviny.');
      return;
    }
    if (writeReason.trim() === '') {
      setError('Zadejte důvod odpisu.');
      return;
    }
    setError(null);
    writeOff.mutate(
      {
        ingredientId: writeOffTarget.ingredientId,
        quantity: Number(writeQty),
        note: writeReason.trim(),
      },
      {
        onSuccess: () => {
          setWriteOffTarget(null);
          setNotice('Odpis uložen.');
        },
        onError: showError,
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Sklad" />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}
      {stock.isError ? <Alert tone="bad">Stav skladu se nepodařilo načíst.</Alert> : null}

      {tab === 'stav' ? (
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Surovina</TH>
                <TH className="text-right">Stav</TH>
                <TH className="text-right">Pojistná zásoba</TH>
                <TH>Upozornění</TH>
                <TH>Akce</TH>
              </TR>
            </THead>
            <TBody>
              {purchased.map((row) => (
                <TR key={row.ingredientId}>
                  <TD>{row.name}</TD>
                  <TD className="text-right tabular-nums">{formatQuantity(row.stock, row.unit)}</TD>
                  <TD className="text-right tabular-nums">
                    {formatQuantity(row.safetyStock, row.unit)}
                  </TD>
                  <TD>
                    {row.belowSafety ? <Badge tone="bad">Pod pojistnou zásobou</Badge> : null}
                  </TD>
                  <TD>
                    <span className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => openAdjust(row)}>
                        Inventura
                      </Button>
                      <Button variant="secondary" onClick={() => openWriteOff(row)}>
                        Odpis
                      </Button>
                    </span>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}

      {tab === 'pohyby' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Surovina" htmlFor="movement-ingredient">
              <Select
                id="movement-ingredient"
                value={ingredientFilter}
                onChange={(event) => setIngredientFilter(event.target.value)}
                className="w-64"
              >
                <option value="">Všechny suroviny</option>
                {purchased.map((row) => (
                  <option key={row.ingredientId} value={row.ingredientId}>
                    {row.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Od" htmlFor="movement-from">
              <Input
                id="movement-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="w-44"
              />
            </Field>
            <Field label="Do" htmlFor="movement-to">
              <Input
                id="movement-to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="w-44"
              />
            </Field>
          </div>

          <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
            <Table>
              <THead>
                <TR>
                  <TH>Čas</TH>
                  <TH>Surovina</TH>
                  <TH>Typ</TH>
                  <TH className="text-right">Množství</TH>
                  <TH>Poznámka / reference</TH>
                </TR>
              </THead>
              <TBody>
                {(movements.data ?? []).map((movement) => {
                  const moment = toBusinessMoment(new Date(movement.at));
                  return (
                    <TR key={movement.id}>
                      <TD className="whitespace-nowrap tabular-nums">
                        {formatDateShortCs(moment.date)} {formatMinute(moment.minute)}
                      </TD>
                      <TD>{movement.ingredientName}</TD>
                      <TD>{MOVEMENT_TYPE_LABELS[movement.type] ?? movement.type}</TD>
                      <TD className="text-right tabular-nums">
                        {signedQuantity(movement.quantity, movement.unit)}
                      </TD>
                      <TD>
                        {movement.note}
                        {movement.note && movement.reference ? ' · ' : ''}
                        {movement.reference}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            {movements.data && movements.data.length === 0 ? (
              <p className="p-4 text-base text-neutral-600">Žádné pohyby.</p>
            ) : null}
          </div>
          {movements.data && movements.data.length >= 500 ? (
            <Alert tone="warn">
              Zobrazeno posledních 500 pohybů. Upřesněte filtry Od a Do pro starší pohyby.
            </Alert>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={adjustTarget !== null}
        onClose={() => setAdjustTarget(null)}
        title={`Inventura – ${adjustTarget?.name ?? ''}`}
      >
        <div className="space-y-3">
          <Field
            label={`Napočítaný stav (${adjustTarget ? unitLabel(adjustTarget.unit) : ''})`}
            htmlFor="adjust-counted"
          >
            <Input
              id="adjust-counted"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={counted}
              onChange={(event) => setCounted(event.target.value)}
            />
          </Field>
          <Field label="Poznámka" htmlFor="adjust-note">
            <Input
              id="adjust-note"
              value={adjustNote}
              onChange={(event) => setAdjustNote(event.target.value)}
            />
          </Field>
          <div className="flex gap-2 pt-2">
            <Button onClick={saveAdjust} loading={adjust.isPending}>
              Uložit inventuru
            </Button>
            <Button variant="ghost" onClick={() => setAdjustTarget(null)}>
              Zpět
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={writeOffTarget !== null}
        onClose={() => setWriteOffTarget(null)}
        title={`Odpis – ${writeOffTarget?.name ?? ''}`}
      >
        <div className="space-y-3">
          <Field
            label="Množství"
            htmlFor="write-off-qty"
            hint={writeOffTarget ? `Jednotka: ${unitLabel(writeOffTarget.unit)}` : undefined}
          >
            <Input
              id="write-off-qty"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={writeQty}
              onChange={(event) => setWriteQty(event.target.value)}
            />
          </Field>
          <Field label="Důvod" htmlFor="write-off-reason">
            <Input
              id="write-off-reason"
              value={writeReason}
              onChange={(event) => setWriteReason(event.target.value)}
            />
          </Field>
          <div className="flex gap-2 pt-2">
            <Button onClick={saveWriteOff} loading={writeOff.isPending}>
              Uložit odpis
            </Button>
            <Button variant="ghost" onClick={() => setWriteOffTarget(null)}>
              Zpět
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
