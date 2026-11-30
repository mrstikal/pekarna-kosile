'use client';

import type { DashboardAlertsDto } from '@bakery/contracts';
import Link from 'next/link';
import { Card } from '@/components/ui';

export function AlertsCard({ alerts, slug }: { alerts: DashboardAlertsDto; slug: string }) {
  return (
    <Card className="space-y-2">
      <h2 className="text-lg font-semibold text-brand-700">Upozornění</h2>
      <ul className="space-y-1 text-base">
        <li className="flex flex-wrap justify-between gap-2">
          <span>Konflikty stálých objednávek</span>
          <span className="flex items-center gap-2">
            <span className="tabular-nums">{alerts.standingOrderConflicts}</span>
            <Link href={`/${slug}/sprava/stale-objednavky`} className="text-brand-700 underline">
              Detail
            </Link>
          </span>
        </li>
        <li className="flex flex-wrap justify-between gap-2">
          <span>Žádosti o spárování</span>
          <span className="flex items-center gap-2">
            <span className="tabular-nums">{alerts.pendingLinkRequests}</span>
            <Link href={`/${slug}/sprava/zakaznici`} className="text-brand-700 underline">
              Detail
            </Link>
          </span>
        </li>
        <li className="flex flex-wrap justify-between gap-2">
          <span>Neodeslané objednávky po termínu</span>
          <span className="flex items-center gap-2">
            <span className="tabular-nums">{alerts.draftOrdersPastReminder}</span>
            <Link href={`/${slug}/sprava/objednavky`} className="text-brand-700 underline">
              Detail
            </Link>
          </span>
        </li>
      </ul>
    </Card>
  );
}
