'use client';

import { formatQuantity } from '@bakery/domain';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Badge, PageHeader, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { useIntermediates } from '@/lib/queries/admin-catalog';

const KIND_LABELS: Record<string, string> = {
  DOUGH: 'Těsto',
  FILLING: 'Náplň',
  TOPPING: 'Posyp',
  STARTER: 'Kvas',
};

export default function IntermediatesPage() {
  const { slug } = useParams<{ slug: string }>();
  const intermediates = useIntermediates();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Polotovary"
        actions={
          <Link
            href={`/${slug}/sprava/katalog/polotovary/novy`}
            className="flex min-h-11 items-center rounded-md bg-brand-600 px-4 text-base font-medium text-white hover:bg-brand-700"
          >
            Nový polotovar
          </Link>
        }
      />

      {intermediates.isError ? <Alert tone="bad">Polotovary se nepodařilo načíst.</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Kód</TH>
              <TH>Název</TH>
              <TH>Druh</TH>
              <TH className="text-right">Výtěžnost</TH>
              <TH>Aktivní</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {(intermediates.data ?? []).map((row) => (
              <TR key={row.id}>
                <TD className="whitespace-nowrap">{row.code}</TD>
                <TD>{row.name}</TD>
                <TD>{KIND_LABELS[row.kind] ?? row.kind}</TD>
                <TD className="text-right tabular-nums">{formatQuantity(row.yieldG, 'g')}</TD>
                <TD>
                  <Badge tone={row.isActive ? 'ok' : 'neutral'}>{row.isActive ? 'Ano' : 'Ne'}</Badge>
                </TD>
                <TD>
                  <Link
                    href={`/${slug}/sprava/katalog/polotovary/${row.id}`}
                    className="inline-flex min-h-11 items-center rounded-md px-2 text-base font-medium text-brand-700 hover:bg-brand-50"
                  >
                    Upravit
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  );
}
