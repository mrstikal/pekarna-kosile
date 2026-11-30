'use client';

import type { DashboardTodayDto } from '@bakery/contracts';
import { formatDateCs } from '@bakery/domain';
import Link from 'next/link';
import { Card } from '@/components/ui';
import { slotLabel } from '@/lib/labels';

export function TodayCard({ today, slug }: { today: DashboardTodayDto; slug: string }) {
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-brand-700">Dnes</h2>
        <Link href={`/${slug}/sprava/vydej`} className="text-base text-brand-700 underline">
          Výdej
        </Link>
      </div>
      <p className="text-sm text-neutral-600">{formatDateCs(today.day.date)}</p>
      <ul className="space-y-1 text-base">
        {today.slots.map((slot) => (
          <li key={slot.slotId} className="flex flex-wrap justify-between gap-2">
            <span>{slotLabel(slot.startMinute, slot.endMinute)}</span>
            <span className="tabular-nums text-neutral-700">
              {slot.reservationCount} rez. · vydáno {slot.pickedUpCount} · {slot.pieces} ks
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-neutral-700">Nevyzvednuté: {today.noShowCount}</p>
    </Card>
  );
}
