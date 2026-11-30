'use client';

import type { ReservationDto } from '@bakery/contracts';
import { formatDateCs } from '@bakery/domain';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Button } from '@/components/ui';
import { slotLabel } from '@/lib/labels';
import { useMeta } from '@/lib/queries/meta';
import { useReservations } from '@/lib/queries/reservations';

function PrintContent() {
  const search = useSearchParams();
  const meta = useMeta();
  const date = search.get('date') ?? meta.data?.now.date ?? '';
  const reservations = useReservations(date ? { date } : {});

  const bySlot = new Map<string, ReservationDto[]>();
  for (const reservation of reservations.data ?? []) {
    if (reservation.status === 'CANCELLED') {
      continue;
    }
    const list = bySlot.get(reservation.slot.id) ?? [];
    list.push(reservation);
    bySlot.set(reservation.slot.id, list);
  }

  if (!date) {
    return null;
  }

  return (
    <div className="space-y-6 bg-white p-4 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold">Výdej rezervací – {formatDateCs(date)}</h1>
        <Button onClick={() => window.print()}>Tisk</Button>
      </div>
      <h1 className="hidden text-2xl font-semibold print:block">Výdej rezervací – {formatDateCs(date)}</h1>

      {(meta.data?.slots ?? []).map((slot) => {
        const rows = (bySlot.get(slot.id) ?? []).sort((a, b) => a.number - b.number);
        if (rows.length === 0) {
          return null;
        }
        return (
          <section key={slot.id}>
            <h2 className="mb-2 text-lg font-semibold">{slotLabel(slot.startMinute, slot.endMinute)}</h2>
            <table className="w-full border-collapse text-left text-base">
              <thead>
                <tr className="border-b border-neutral-400">
                  <th className="w-14 py-1">Č.</th>
                  <th className="py-1">Zákazník</th>
                  <th className="py-1">Telefon</th>
                  <th className="py-1">Položky</th>
                  <th className="py-1">Cena</th>
                  <th className="w-8 py-1">✓</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((reservation) => (
                  <tr key={reservation.id} className="border-b border-neutral-200 align-top">
                    <td className="py-1">{reservation.number}</td>
                    <td className="py-1">{reservation.customer.name}</td>
                    <td className="py-1">{reservation.customer.phone}</td>
                    <td className="py-1">
                      {reservation.lines.map((line) => `${line.quantity}× ${line.productName}`).join(', ')}
                    </td>
                    <td className="py-1">{(reservation.totalHalers / 100).toFixed(2).replace('.', ',')} Kč</td>
                    <td className="py-1">☐</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}

export default function PrintPage() {
  return (
    <Suspense fallback={null}>
      <PrintContent />
    </Suspense>
  );
}
