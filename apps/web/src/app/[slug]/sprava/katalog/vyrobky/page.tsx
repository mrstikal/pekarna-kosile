'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Alert,
  Badge,
  MoneyText,
  PageHeader,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/labels';
import { useProducts } from '@/lib/queries/admin-catalog';

export default function ProductsPage() {
  const { slug } = useParams<{ slug: string }>();
  const products = useProducts();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Výrobky"
        actions={
          <Link
            href={`/${slug}/sprava/katalog/vyrobky/novy`}
            className="flex min-h-11 items-center rounded-md bg-brand-600 px-4 text-base font-medium text-white hover:bg-brand-700"
          >
            Nový výrobek
          </Link>
        }
      />

      {products.isError ? <Alert tone="bad">Výrobky se nepodařilo načíst.</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Kód</TH>
              <TH>Název</TH>
              <TH>Kategorie</TH>
              <TH className="text-right">Cena</TH>
              <TH>Aktivní</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {(products.data ?? []).map((row) => (
              <TR key={row.id}>
                <TD className="whitespace-nowrap">{row.code}</TD>
                <TD>{row.name}</TD>
                <TD>{CATEGORY_LABELS[row.category] ?? row.category}</TD>
                <TD className="text-right">
                  <MoneyText halers={row.priceHalers} />
                </TD>
                <TD>
                  <Badge tone={row.isActive ? 'ok' : 'neutral'}>{row.isActive ? 'Ano' : 'Ne'}</Badge>
                </TD>
                <TD>
                  <Link
                    href={`/${slug}/sprava/katalog/vyrobky/${row.id}`}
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
