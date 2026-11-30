'use client';

import type { ReservationDto } from '@bakery/contracts';
import { addDays, formatDateCs } from '@bakery/domain';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, Input, PageHeader, Tabs } from '@/components/ui';
import { ReservationCard } from '@/components/reservations/ReservationCard';
import { slotLabel } from '@/lib/labels';
import { useMeta } from '@/lib/queries/meta';
import { useStaffWorkday } from '@/lib/workday';
import { useChangeReservationStatus, useReservations } from '@/lib/queries/reservations';

export default function PickupPage() {
  const { slug } = useParams<{ slug: string }>();
  const meta = useMeta();
  const workday = useStaffWorkday();
  const [date, setDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const [search, setSearch] = useState('');
  const [cancelTarget, setCancelTarget] = useState<ReservationDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reservations = useReservations(date ? { date } : {});
  const changeStatus = useChangeReservationStatus();

  useEffect(() => {
    if (!meta.data || !workday || date) {
      return;
    }
    setDate(workday.defaultDate);
    setSlotId(meta.data.slots[0]?.id ?? '');
  }, [meta.data, workday, date]);

  if (!meta.data || !date) {
    return null;
  }

  const today = meta.data.now.date;
  const active = (reservations.data ?? []).filter((reservation) => reservation.status !== 'CANCELLED');
  const counts = new Map<string, number>();
  for (const reservation of active) {
    counts.set(reservation.slot.id, (counts.get(reservation.slot.id) ?? 0) + 1);
  }
  const tabs = meta.data.slots.map((slot) => ({
    id: slot.id,
    label: `${slotLabel(slot.startMinute, slot.endMinute)} (${counts.get(slot.id) ?? 0})`,
  }));
  const needle = search.trim().toLowerCase();
  const visible = active
    .filter((reservation) => reservation.slot.id === slotId)
    .filter((reservation) => {
      if (!needle) {
        return true;
      }
      return (
        reservation.customer.name.toLowerCase().includes(needle) ||
        String(reservation.number) === needle
      );
    });

  const setStatus = (id: string, status: 'READY' | 'PICKED_UP' | 'CANCELLED') => {
    setError(null);
    changeStatus.mutate(
      { id, input: { status } },
      { onError: () => setError('Změnu stavu se nepodařilo uložit.') },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Výdej"
        actions={
          <Link
            href={`/${slug}/sprava/vydej/tisk?date=${date}`}
            className="flex min-h-11 items-center rounded-md border border-brand-500 bg-white px-4 text-base text-brand-700 hover:bg-brand-50"
          >
            Tisk
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setDate(addDays(today, -1))}>
          Včera
        </Button>
        {workday?.hideToday ? null : (
          <Button variant={date === today ? 'primary' : 'secondary'} onClick={() => setDate(today)}>
            Dnes
          </Button>
        )}
        <Button
          variant={date === addDays(today, 1) ? 'primary' : 'secondary'}
          onClick={() => setDate(addDays(today, 1))}
        >
          Zítra
        </Button>
        <Input
          type="date"
          aria-label="Datum"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="w-44"
        />
        <Input
          type="search"
          aria-label="Hledat"
          placeholder="Jméno nebo číslo"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-56"
        />
      </div>

      <p className="text-sm text-neutral-600">{formatDateCs(date)}</p>
      <Tabs tabs={tabs} active={slotId} onChange={setSlotId} />

      {error ? <Alert tone="bad">{error}</Alert> : null}
      <div className="space-y-3">
        {visible.map((reservation) => (
          <ReservationCard
            key={reservation.id}
            reservation={reservation}
            today={today}
            onStatus={setStatus}
            onCancel={setCancelTarget}
          />
        ))}
        {visible.length === 0 ? <p className="text-base text-neutral-600">Žádné rezervace.</p> : null}
      </div>

      <Dialog open={cancelTarget !== null} onClose={() => setCancelTarget(null)} title="Zrušit rezervaci">
        <p className="text-base">
          Opravdu chcete zrušit rezervaci č. {cancelTarget?.number} pro {cancelTarget?.customer.name}?
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="danger"
            onClick={() => {
              if (cancelTarget) {
                setStatus(cancelTarget.id, 'CANCELLED');
              }
              setCancelTarget(null);
            }}
          >
            Ano, zrušit
          </Button>
          <Button variant="ghost" onClick={() => setCancelTarget(null)}>
            Zpět
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
