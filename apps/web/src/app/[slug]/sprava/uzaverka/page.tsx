'use client';

import { addDays, formatDateCs, parseMinute } from '@bakery/domain';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Input, PageHeader, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { RequireRole } from '@/components/auth/RequireRole';
import { ApiError } from '@/lib/api';
import { useClosure, useSaveClosure } from '@/lib/queries/closures';
import { useMeta } from '@/lib/queries/meta';

interface RowValues {
  leftover: string;
  soldOut: string;
}

function timeInputValue(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function ClosureContent() {
  const meta = useMeta();
  const [date, setDate] = useState('');
  const [values, setValues] = useState<Record<string, RowValues>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seededDate = useRef<string | null>(null);
  const dirty = useRef(false);

  const closure = useClosure(date);
  const save = useSaveClosure(date);

  useEffect(() => {
    if (meta.data && !date) {
      setDate(meta.data.now.date);
    }
  }, [meta.data, date]);

  useEffect(() => {
    if (!closure.data) {
      return;
    }
    if (seededDate.current === closure.data.date && dirty.current) {
      return;
    }
    const next: Record<string, RowValues> = {};
    for (const line of closure.data.lines) {
      next[line.productId] = {
        leftover: String(line.leftoverQty),
        soldOut: line.soldOutMinute === null ? '' : timeInputValue(line.soldOutMinute),
      };
    }
    setValues(next);
    seededDate.current = closure.data.date;
    dirty.current = false;
  }, [closure.data]);

  if (!meta.data || !date) {
    return null;
  }

  const today = meta.data.now.date;

  const submit = () => {
    if (!closure.data) {
      return;
    }
    setError(null);
    setNotice(null);
    const lines = closure.data.lines.map((line) => {
      const row = values[line.productId] ?? { leftover: '0', soldOut: '' };
      const rawLeftover = row.leftover.trim();
      const rawSoldOut = row.soldOut.trim();
      return {
        productId: line.productId,
        leftoverQty: rawLeftover === '' ? 0 : Number(rawLeftover),
        soldOutMinute: rawSoldOut === '' ? null : parseMinute(rawSoldOut),
      };
    });
    save.mutate(
      { lines },
      {
        onSuccess: () => {
          dirty.current = false;
          setNotice('Uzávěrka uložena.');
        },
        onError: (err) =>
          setError(err instanceof ApiError ? err.message : 'Uzávěrku se nepodařilo uložit.'),
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Uzávěrka dne" />

      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Datum"
          value={date}
          max={today}
          onChange={(event) => {
            dirty.current = false;
            seededDate.current = null;
            setDate(event.target.value);
            setNotice(null);
            setError(null);
          }}
          className="w-44"
        />
        <Button
          variant="secondary"
          onClick={() => {
            setDate(addDays(today, -1));
            setNotice(null);
            setError(null);
          }}
        >
          Včera
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setDate(today);
            setNotice(null);
            setError(null);
          }}
        >
          Dnes
        </Button>
      </div>

      <p className="text-sm text-neutral-600">{date ? formatDateCs(date) : ''}</p>

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}
      {closure.isError ? <Alert tone="bad">Uzávěrku se nepodařilo načíst.</Alert> : null}

      {closure.data ? (
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Výrobek</TH>
                <TH className="text-right">Upečeno</TH>
                <TH className="text-right">Vydané rezervace</TH>
                <TH className="text-right">Nevyzvednuté</TH>
                <TH className="text-right">K prodeji</TH>
                <TH>Zbylo (ks)</TH>
                <TH>Vyprodáno v</TH>
              </TR>
            </THead>
            <TBody>
              {closure.data.lines.map((line) => {
                const row = values[line.productId] ?? { leftover: '0', soldOut: '' };
                return (
                  <TR key={line.productId}>
                    <TD>{line.productName}</TD>
                    <TD className="text-right tabular-nums">{line.planned}</TD>
                    <TD className="text-right tabular-nums">{line.pickedUpReserved}</TD>
                    <TD className="text-right tabular-nums">{line.noShowReserved}</TD>
                    <TD className="text-right tabular-nums">{line.counterStock}</TD>
                    <TD>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        aria-label={`${line.productName} – Zbylo (ks)`}
                        value={row.leftover}
                        onChange={(event) => {
                          dirty.current = true;
                          setValues((current) => ({
                            ...current,
                            [line.productId]: {
                              ...row,
                              leftover: event.target.value,
                            },
                          }));
                        }}
                        className="w-28"
                      />
                    </TD>
                    <TD>
                      <Input
                        type="time"
                        aria-label={`${line.productName} – Vyprodáno v`}
                        value={row.soldOut}
                        onChange={(event) => {
                          dirty.current = true;
                          setValues((current) => ({
                            ...current,
                            [line.productId]: {
                              ...row,
                              soldOut: event.target.value,
                            },
                          }));
                        }}
                        className="w-36"
                      />
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
          {closure.data.lines.length === 0 ? (
            <p className="p-4 text-base text-neutral-600">Žádné položky pro uzávěrku.</p>
          ) : null}
        </div>
      ) : null}

      <Button onClick={submit} loading={save.isPending} disabled={!closure.data}>
        Uložit uzávěrku
      </Button>
    </div>
  );
}

export default function ClosurePage() {
  return (
    <RequireRole roles={['OWNER', 'STAFF']}>
      <ClosureContent />
    </RequireRole>
  );
}
