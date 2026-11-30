'use client';

import type { ReservationDto } from '@bakery/contracts';
import { Button, Card, MoneyText } from '@/components/ui';
import { StatusBadge } from './StatusBadge';

export function ReservationCard({
  reservation,
  today,
  onStatus,
  onCancel,
}: {
  reservation: ReservationDto;
  today: string;
  onStatus: (id: string, status: 'READY' | 'PICKED_UP' | 'CANCELLED') => void;
  onCancel: (reservation: ReservationDto) => void;
}) {
  const canReady = reservation.status === 'CONFIRMED';
  const canPickUp = reservation.status === 'CONFIRMED' || reservation.status === 'READY';
  const canForcePickUp = reservation.status === 'NO_SHOW' && reservation.date === today;
  const canCancel = reservation.status === 'CONFIRMED' || reservation.status === 'READY';

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">
            #{reservation.number} · {reservation.customer.name}
          </p>
          <p className="text-sm text-neutral-600">{reservation.customer.phone}</p>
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
      {reservation.note ? <p className="mt-2 text-sm text-neutral-600">Poznámka: {reservation.note}</p> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <MoneyText halers={reservation.totalHalers} />
        <div className="flex flex-wrap gap-2">
          {canReady ? (
            <Button variant="secondary" onClick={() => onStatus(reservation.id, 'READY')}>
              Připraveno
            </Button>
          ) : null}
          {canPickUp ? <Button onClick={() => onStatus(reservation.id, 'PICKED_UP')}>Vydáno</Button> : null}
          {canForcePickUp ? <Button onClick={() => onStatus(reservation.id, 'PICKED_UP')}>Přesto vydáno</Button> : null}
          {canCancel ? (
            <Button variant="danger" onClick={() => onCancel(reservation)}>
              Zrušit
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
