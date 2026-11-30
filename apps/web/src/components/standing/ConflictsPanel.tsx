'use client';

import type { ConflictDto } from '@bakery/contracts';
import { formatDateCs } from '@bakery/domain';
import { Button, Table, TBody, TD, TH, THead, TR } from '@/components/ui';

interface ConflictsPanelProps {
  conflicts: ConflictDto[];
  resolving: boolean;
  onResolve: (id: string) => void;
}

export function ConflictsPanel({ conflicts, resolving, onResolve }: ConflictsPanelProps) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-brand-700">Neřešené konflikty</h2>
      {conflicts.length === 0 ? (
        <p className="text-base text-neutral-600">Žádné neřešené konflikty.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Datum</TH>
                <TH>Zákazník</TH>
                <TH>Zpráva</TH>
                <TH>Akce</TH>
              </TR>
            </THead>
            <TBody>
              {conflicts.map((conflict) => (
                <TR key={conflict.id}>
                  <TD className="whitespace-nowrap">{formatDateCs(conflict.date)}</TD>
                  <TD>{conflict.customerName}</TD>
                  <TD>{conflict.message}</TD>
                  <TD>
                    <Button
                      variant="secondary"
                      loading={resolving}
                      onClick={() => onResolve(conflict.id)}
                    >
                      Vyřešeno
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </section>
  );
}
