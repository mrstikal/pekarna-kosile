'use client';

import type { ReservationDetailDto } from '@bakery/contracts';
import { formatMinute, toBusinessMoment } from '@bakery/domain';
import { Button, Dialog } from '@/components/ui';
import { EVENT_LABELS, STATUS_LABELS } from '@/lib/labels';
import { StatusBadge } from './StatusBadge';

function eventTime(at: string): string {
  const moment = toBusinessMoment(new Date(at));
  return formatMinute(moment.minute);
}

export function ReservationDetailDialog({
  open,
  onClose,
  reservation,
  onEdit,
}: {
  open: boolean;
  onClose: () => void;
  reservation: ReservationDetailDto | undefined;
  onEdit?: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={reservation ? `Rezervace č. ${reservation.number}` : 'Rezervace'}
    >
      {!reservation ? null : (
        <div className="space-y-4">
          <p className="text-base">
            {reservation.customer.name} · {reservation.customer.phone}
          </p>
          <StatusBadge status={reservation.status} />
          <ul className="space-y-1 text-base">
            {reservation.lines.map((line) => (
              <li key={`${line.productId}-${line.waveId}`}>
                {line.quantity}× {line.productName}
              </li>
            ))}
          </ul>
          <div>
            <h3 className="mb-1 text-base font-semibold">Historie</h3>
            <ul className="space-y-1 text-sm text-neutral-600">
              {reservation.events.map((event, index) => (
                <li key={`${event.at}-${index}`}>
                  {eventTime(event.at)} {EVENT_LABELS[event.type] ?? STATUS_LABELS[event.type] ?? event.type}
                  {event.userDisplayName ? ` · ${event.userDisplayName}` : ''}
                </li>
              ))}
            </ul>
          </div>
          {onEdit && (reservation.status === 'CONFIRMED' || reservation.status === 'READY') ? (
            <Button variant="secondary" onClick={onEdit}>
              Upravit položky
            </Button>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
