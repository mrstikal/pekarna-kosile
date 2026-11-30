'use client';

import type { PlanItemViewDto } from '@bakery/contracts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Dialog, Field, Input } from '@/components/ui';

interface WalkinOverrideDialogProps {
  open: boolean;
  item: PlanItemViewDto | null;
  items: PlanItemViewDto[];
  waves: { id: string; name: string }[];
  saving?: boolean;
  onClose: () => void;
  onSave: (items: { productId: string; waveId: string; quantity: number | null }[]) => void;
  onClear: () => void;
}

export function WalkinOverrideDialog({
  open,
  item,
  items,
  waves,
  saving = false,
  onClose,
  onSave,
  onClear,
}: WalkinOverrideDialogProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const seededKey = useRef<string | null>(null);
  const dirty = useRef(false);

  const rows = useMemo(() => {
    if (!item) {
      return [];
    }
    const waveOrder = new Map(waves.map((wave, index) => [wave.id, index]));
    return items
      .filter((row) => row.productId === item.productId && row.state === 'OPEN')
      .sort((a, b) => (waveOrder.get(a.waveId) ?? 0) - (waveOrder.get(b.waveId) ?? 0));
  }, [item, items, waves]);

  useEffect(() => {
    if (!open) {
      seededKey.current = null;
      dirty.current = false;
      return;
    }
    if (!item) {
      return;
    }
    if (seededKey.current === item.productId && dirty.current) {
      return;
    }
    const next: Record<string, string> = {};
    for (const row of rows) {
      next[row.waveId] = row.hasOverride ? String(row.walkin) : '';
    }
    setValues(next);
    seededKey.current = item.productId;
    dirty.current = false;
  }, [open, item, rows]);

  const save = () => {
    if (!item) {
      return;
    }
    onSave(
      rows.map((row) => {
        const raw = (values[row.waveId] ?? '').trim();
        return {
          productId: item.productId,
          waveId: row.waveId,
          quantity: raw === '' ? null : Number(raw),
        };
      }),
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title={`Úprava pultu – ${item?.productName ?? ''}`}>
      <div className="space-y-3">
        {rows.map((row) => {
          const waveName = waves.find((wave) => wave.id === row.waveId)?.name ?? row.waveName;
          const id = `walkin-${row.waveId}`;
          return (
            <Field key={row.waveId} label={waveName} htmlFor={id} hint={`Odhad pro pult: ${row.walkin} ks`}>
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={values[row.waveId] ?? ''}
                onChange={(event) => {
                  dirty.current = true;
                  setValues((current) => ({ ...current, [row.waveId]: event.target.value }));
                }}
              />
            </Field>
          );
        })}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button onClick={save} loading={saving}>
            Uložit
          </Button>
          <Button variant="secondary" onClick={onClear} loading={saving}>
            Zrušit úpravu
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Zpět
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
