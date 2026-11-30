'use client';

import type { ReservationDto } from '@bakery/contracts';
import { formatDateCs } from '@bakery/domain';
import { useState } from 'react';
import { Button, Card, Dialog, EmptyState, PageHeader, MoneyText, Spinner } from '@/components/ui';
import { RequireRole } from '@/components/auth/RequireRole';
import { StatusBadge } from '@/components/reservations/StatusBadge';
import { slotLabel } from '@/lib/labels';
import { useMeta } from '@/lib/queries/meta';
import { useCancelMyReservation, useMyReservations } from '@/lib/queries/my';

function MyReservationsContent() {
  const meta = useMeta();
  const reservations = useMyReservations();
  const cancel = useCancelMyReservation();
  const [target, setTarget] = useState<ReservationDto | null>(null);

  if (!meta.data || reservations.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const today = meta.data.now.date;
  const all = reservations.data ?? [];
  const upcoming = all.filter((reservation) => reservation.date >= today);
  const past = all.filter((reservation) => reservation.date < today);

  const renderCard = (reservation: ReservationDto) => (
    <Card key={reservation.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">Rezervace č. {reservation.number}</p>
          <p className="text-base text-neutral-600">
            {formatDateCs(reservation.date)} · {slotLabel(reservation.slot.startMinute, reservation.slot.endMinute)}
          </p>
        </div>
        <StatusBadge status={reservation.status} />
      </div>
      <ul className="mt-2 space-y-1 text-base">
        {reservation.lines.map((line) => (
          <li key={`${line.productId}-${line.waveId}`}>
            {line.quantity}× {line.productName}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <MoneyText halers={reservation.totalHalers} />
        {reservation.canCancel ? (
          <Button variant="danger" onClick={() => setTarget(reservation)}>
            Zrušit
          </Button>
        ) : null}
      </div>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Moje rezervace" />
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-brand-700">Nadcházející</h2>
        {upcoming.length > 0 ? upcoming.map(renderCard) : <EmptyState title="Žádné nadcházející rezervace" />}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-brand-700">Proběhlé</h2>
        {past.length > 0 ? past.map(renderCard) : <EmptyState title="Žádné proběhlé rezervace" />}
      </section>

      <Dialog open={target !== null} onClose={() => setTarget(null)} title="Zrušit rezervaci">
        <p className="text-base">Opravdu chcete zrušit rezervaci č. {target?.number}?</p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="danger"
            loading={cancel.isPending}
            onClick={() => {
              if (target) {
                cancel.mutate(target.id, { onSettled: () => setTarget(null) });
              }
            }}
          >
            Ano, zrušit
          </Button>
          <Button variant="ghost" onClick={() => setTarget(null)}>
            Zpět
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function MyReservationsPage() {
  return (
    <RequireRole roles={['CUSTOMER']}>
      <MyReservationsContent />
    </RequireRole>
  );
}
