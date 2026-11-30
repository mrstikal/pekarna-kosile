'use client';

import { formatDateCs } from '@bakery/domain';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Field,
  Input,
  MoneyText,
  PageHeader,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from '@/lib/labels';
import { usePurchaseOrders } from '@/lib/queries/orders';

const UNBOUNDED_FROM = '2000-01-01';
const UNBOUNDED_TO = '2099-12-31';

export default function PurchaseOrdersPage() {
  const { slug } = useParams<{ slug: string }>();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const orders = usePurchaseOrders({
    from: from || UNBOUNDED_FROM,
    to: to || UNBOUNDED_TO,
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Objednávky surovin" />

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Od" htmlFor="orders-from">
          <Input
            id="orders-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="w-44"
          />
        </Field>
        <Field label="Do" htmlFor="orders-to">
          <Input
            id="orders-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="w-44"
          />
        </Field>
      </div>

      {orders.isError ? <Alert tone="bad">Objednávky se nepodařilo načíst.</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Závoz</TH>
              <TH>Stav</TH>
              <TH className="text-right">Položek</TH>
              <TH className="text-right">Celkem</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {(orders.data ?? []).map((order) => (
              <TR key={order.id}>
                <TD>{formatDateCs(order.deliveryDate)}</TD>
                <TD>
                  <Badge tone={ORDER_STATUS_TONES[order.status] ?? 'neutral'}>
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </Badge>
                </TD>
                <TD className="text-right tabular-nums">{order.lineCount}</TD>
                <TD className="text-right">
                  <MoneyText halers={order.totalHalers} />
                </TD>
                <TD>
                  <Link
                    href={`/${slug}/sprava/objednavky/${order.id}`}
                    className="inline-flex min-h-11 items-center rounded-md px-2 text-base font-medium text-brand-700 hover:bg-brand-50"
                  >
                    Detail
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        {orders.data && orders.data.length === 0 ? (
          <p className="p-4 text-base text-neutral-600">Žádné objednávky.</p>
        ) : null}
      </div>
    </div>
  );
}
