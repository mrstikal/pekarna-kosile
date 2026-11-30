'use client';

import type { DashboardOrderDto } from '@bakery/contracts';
import Link from 'next/link';
import { Card, MoneyText } from '@/components/ui';
import { ORDER_STATUS_LABELS } from '@/lib/labels';

export function OrderCard({ order, slug }: { order: DashboardOrderDto | null; slug: string }) {
  return (
    <Card className="space-y-2">
      <h2 className="text-lg font-semibold text-brand-700">Objednávka surovin</h2>
      {order === null ? (
        <p className="text-base text-neutral-600">Zatím žádná objednávka.</p>
      ) : (
        <>
          <p className="text-base text-neutral-800">
            Stav: {ORDER_STATUS_LABELS[order.status] ?? order.status} ·{' '}
            <MoneyText halers={order.totalHalers} />
          </p>
          <p className="text-base text-neutral-700">
            {order.status === 'DRAFT'
              ? `Do termínu zbývá ${Math.floor(order.minutesToDeadline / 60)} h ${order.minutesToDeadline % 60} min`
              : (ORDER_STATUS_LABELS[order.status] ?? order.status)}
          </p>
          <Link
            href={`/${slug}/sprava/objednavky/${order.id}`}
            className="text-base text-brand-700 underline"
          >
            Detail
          </Link>
        </>
      )}
    </Card>
  );
}
