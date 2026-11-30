'use client';

import type { PlanItemViewDto } from '@bakery/contracts';
import { Badge, Button, Table, TBody, TD, TH, THead, TR } from '@/components/ui';

interface PlanItemsTableProps {
  items: PlanItemViewDto[];
  waves: { id: string; name: string }[];
  isOwner?: boolean;
  onEdit?: (item: PlanItemViewDto) => void;
}

function sortItems(items: PlanItemViewDto[], waves: { id: string; name: string }[]): PlanItemViewDto[] {
  const waveOrder = new Map(waves.map((wave, index) => [wave.id, index]));
  return [...items].sort((a, b) => {
    const waveA = waveOrder.get(a.waveId) ?? 0;
    const waveB = waveOrder.get(b.waveId) ?? 0;
    if (waveA !== waveB) {
      return waveA - waveB;
    }
    return a.productName.localeCompare(b.productName, 'cs');
  });
}

export function PlanItemsTable({ items, waves, isOwner = false, onEdit }: PlanItemsTableProps) {
  const sorted = sortItems(items, waves);
  const editShown = new Set<string>();

  if (sorted.length === 0) {
    return <p className="text-base text-neutral-600">Žádné položky plánu.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
      <Table>
        <THead>
          <TR>
            <TH>Vlna</TH>
            <TH>Výrobek</TH>
            <TH className="text-right">Rezervace</TH>
            <TH className="text-right">Pult</TH>
            <TH className="text-right">Pojistka</TH>
            <TH className="text-right">Doplnění</TH>
            <TH className="text-right">Celkem</TH>
          </TR>
        </THead>
        <TBody>
          {sorted.map((item) => {
            const showEdit = isOwner && item.state === 'OPEN' && !editShown.has(item.productId);
            if (showEdit) {
              editShown.add(item.productId);
            }
            return (
              <TR key={`${item.productId}-${item.waveId}`}>
                <TD>{item.waveName}</TD>
                <TD>
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {item.productName}
                    {item.hasOverride ? <Badge tone="info">upraveno</Badge> : null}
                  </span>
                  {showEdit ? (
                    <span className="mt-1 block">
                      <Button variant="ghost" onClick={() => onEdit?.(item)}>
                        Upravit pult
                      </Button>
                    </span>
                  ) : null}
                </TD>
                <TD className="text-right tabular-nums">{item.reserved}</TD>
                <TD className="text-right tabular-nums">{item.walkin}</TD>
                <TD className="text-right tabular-nums">{item.safety}</TD>
                <TD className="text-right tabular-nums">{item.fillup}</TD>
                <TD className="text-right font-semibold tabular-nums">{item.planned}</TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
}
