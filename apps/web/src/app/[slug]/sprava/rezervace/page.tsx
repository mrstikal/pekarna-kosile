'use client';

import { addDays, formatDateCs } from '@bakery/domain';
import { useEffect, useState } from 'react';
import { Input, PageHeader, Select, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { EditLinesDialog } from '@/components/reservations/EditLinesDialog';
import { ReservationDetailDialog } from '@/components/reservations/ReservationDetailDialog';
import { StatusBadge } from '@/components/reservations/StatusBadge';
import { slotLabel } from '@/lib/labels';
import { useMeta } from '@/lib/queries/meta';
import { useReservation, useReservations } from '@/lib/queries/reservations';

export default function ReservationsPage() {
  const meta = useMeta();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const reservations = useReservations({
    from: from || undefined,
    to: to || undefined,
    status: (status || undefined) as 'CONFIRMED' | undefined,
    q: q || undefined,
  });
  const detail = useReservation(selectedId);

  useEffect(() => {
    if (!meta.data || from) {
      return;
    }
    setFrom(meta.data.now.date);
    setTo(addDays(meta.data.now.date, 7));
  }, [meta.data, from]);

  return (
    <div className="space-y-4">
      <PageHeader title="Rezervace" />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">
          Od
          <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 w-44" />
        </label>
        <label className="text-sm font-medium">
          Do
          <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 w-44" />
        </label>
        <label className="text-sm font-medium">
          Stav
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 w-48">
            <option value="">Vše</option>
            <option value="CONFIRMED">Potvrzeno</option>
            <option value="READY">Připraveno</option>
            <option value="PICKED_UP">Vydáno</option>
            <option value="NO_SHOW">Nevyzvednuto</option>
            <option value="CANCELLED">Zrušeno</option>
          </Select>
        </label>
        <label className="min-w-56 flex-1 text-sm font-medium">
          Hledat
          <Input
            type="search"
            placeholder="Jméno nebo číslo"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            className="mt-1"
          />
        </label>
      </div>

      <Table>
        <THead>
          <TR>
            <TH>Č.</TH>
            <TH>Datum</TH>
            <TH>Okno</TH>
            <TH>Zákazník</TH>
            <TH>Stav</TH>
            <TH>Cena</TH>
          </TR>
        </THead>
        <TBody>
          {(reservations.data ?? []).map((reservation) => (
            <TR
              key={reservation.id}
              aria-label={`Rezervace č. ${reservation.number}`}
              onActivate={() => setSelectedId(reservation.id)}
            >
              <TD>{reservation.number}</TD>
              <TD>{formatDateCs(reservation.date)}</TD>
              <TD>{slotLabel(reservation.slot.startMinute, reservation.slot.endMinute)}</TD>
              <TD>{reservation.customer.name}</TD>
              <TD>
                <StatusBadge status={reservation.status} />
              </TD>
              <TD>{(reservation.totalHalers / 100).toFixed(2).replace('.', ',')} Kč</TD>
            </TR>
          ))}
        </TBody>
      </Table>

      <ReservationDetailDialog
        open={selectedId !== null && !editing}
        onClose={() => setSelectedId(null)}
        reservation={detail.data}
        onEdit={() => setEditing(true)}
      />
      <EditLinesDialog
        open={editing}
        onClose={() => setEditing(false)}
        reservation={detail.data}
        onSaved={() => {
          detail.refetch();
          setEditing(false);
        }}
      />
    </div>
  );
}
