'use client';

import type { CustomerDto, StaffReservationInput } from '@bakery/contracts';
import { formatCzk, pluralCs } from '@bakery/domain';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, PageHeader, Textarea, Field } from '@/components/ui';
import { CustomerPicker } from '@/components/reservations/CustomerPicker';
import { DayPicker } from '@/components/reservations/DayPicker';
import { SlotPicker } from '@/components/reservations/SlotPicker';
import { StaffProductGrid } from '@/components/reservations/StaffProductGrid';
import { ApiError } from '@/lib/api';
import { useAvailability } from '@/lib/queries/availability';
import { useMeta } from '@/lib/queries/meta';
import { useCreateStaffReservation } from '@/lib/queries/reservations';
import { useStaffWorkday } from '@/lib/workday';

interface SuccessResult {
  number: number;
  warnings: string[];
}

export default function NewReservationPage() {
  const { slug } = useParams<{ slug: string }>();
  const meta = useMeta();
  const workday = useStaffWorkday();
  const createReservation = useCreateStaffReservation();
  const [customer, setCustomer] = useState<CustomerDto | null>(null);
  const [date, setDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<SuccessResult | null>(null);
  const availability = useAvailability(date, Boolean(date));

  const firstOpenSlot = (forDate: string): string => {
    if (!meta.data) {
      return '';
    }
    const today = meta.data.now.date;
    const usable = meta.data.slots.find(
      (slot) => forDate !== today || slot.endMinute > meta.data!.now.minute,
    );
    return usable?.id ?? meta.data.slots[0]?.id ?? '';
  };

  useEffect(() => {
    if (!meta.data || !workday || date) {
      return;
    }
    setDate(workday.defaultDate);
    setSlotId(firstOpenSlot(workday.defaultDate));
  }, [meta.data, workday, date]);

  const changeDate = (next: string) => {
    setDate(next);
    setSlotId(firstOpenSlot(next));
    setQuantities({});
    setMessage(null);
  };

  const changeQuantity = (productId: string, quantity: number) => {
    setQuantities((current) => ({ ...current, [productId]: quantity }));
  };

  const lines = useMemo(
    () =>
      Object.entries(quantities)
        .filter(([, quantity]) => quantity > 0)
        .map(([productId, quantity]) => ({ productId, quantity })),
    [quantities],
  );
  const pieces = lines.reduce((sum, line) => sum + line.quantity, 0);
  const price = lines.reduce((sum, line) => {
    const product = availability.data?.products.find((candidate) => candidate.productId === line.productId);
    return sum + line.quantity * (product?.priceHalers ?? 0);
  }, 0);

  const reset = () => {
    setCustomer(null);
    setQuantities({});
    setNote('');
    setResult(null);
    setMessage(null);
    const start = workday?.defaultDate ?? meta.data?.now.date ?? '';
    setDate(start);
    setSlotId(firstOpenSlot(start));
  };

  const submit = () => {
    setMessage(null);
    if (!customer) {
      setMessage('Vyberte zákazníka.');
      return;
    }
    if (!slotId) {
      setMessage('Vyberte výdejní okno.');
      return;
    }
    if (lines.length === 0) {
      setMessage('Přidejte alespoň jednu položku.');
      return;
    }
    const body: StaffReservationInput = {
      customerId: customer.id,
      date,
      slotId,
      lines,
      note: note || undefined,
    };
    createReservation.mutate(body, {
      onSuccess: (created) => {
        setResult({ number: created.number, warnings: created.warnings });
        availability.refetch();
      },
      onError: (error) => {
        if (!(error instanceof ApiError)) {
          setMessage('Rezervaci se nepodařilo uložit.');
          return;
        }
        if (error.code === 'NOT_AVAILABLE') {
          const items = (error.details as { items?: { productId: string; maxAvailable: number }[] })?.items ?? [];
          const text = items
            .map((item) => {
              const product = availability.data?.products.find(
                (candidate) => candidate.productId === item.productId,
              );
              return `${product?.name ?? item.productId}: k dispozici jen ${item.maxAvailable} ks`;
            })
            .join(', ');
          setMessage(text || error.message);
          availability.refetch();
          return;
        }
        if (error.code === 'RULE_VIOLATION') {
          const violations = (error.details as { message?: string }[] | undefined) ?? [];
          setMessage(violations.map((violation) => violation.message).filter(Boolean).join(' ') || error.message);
          return;
        }
        setMessage(error.message);
      },
    });
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Nová rezervace" />
        <Alert tone="ok">Rezervace č. {result.number} uložena.</Alert>
        {result.warnings.includes('CUSTOMER_HAS_NO_SHOWS') ? (
          <Alert tone="warn">Zákazník má nevyzvednuté rezervace.</Alert>
        ) : null}
        <div className="flex gap-2">
          <Button onClick={reset}>Nová rezervace</Button>
          <Link
            href={`/${slug}/sprava/vydej`}
            className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
          >
            Přejít na výdej
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey && event.key === 'Enter') {
          event.preventDefault();
          submit();
        }
      }}
    >
      <PageHeader title="Nová rezervace" />

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-brand-700">Zákazník</h2>
        <CustomerPicker value={customer} onSelect={(selected) => setCustomer(selected)} />
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-brand-700">Den a výdejní okno</h2>
        <DayPicker hideToday={workday?.hideToday ?? false} date={date} onChange={changeDate} />
        <SlotPicker date={date} slotId={slotId} onChange={setSlotId} availability={availability.data} />
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-brand-700">Položky</h2>
        <StaffProductGrid
          slotId={slotId}
          availability={availability.data}
          quantities={quantities}
          onChange={changeQuantity}
        />
      </section>

      <Card className="space-y-3">
        <p className="text-lg font-semibold">
          {pieces} {pluralCs(pieces, 'kus', 'kusy', 'kusů')} · {formatCzk(price)}
        </p>
        <Field label="Poznámka" htmlFor="reservation-note">
          <Textarea id="reservation-note" value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {message ? <Alert tone="bad">{message}</Alert> : null}
        <Button type="submit" size="lg" loading={createReservation.isPending}>
          Uložit rezervaci
        </Button>
      </Card>
    </form>
  );
}
