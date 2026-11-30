'use client';

import type { MyReservationInput } from '@bakery/contracts';
import { formatCzk } from '@bakery/domain';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert, Button, Card, EmptyState, Field, PageHeader, QuantityStepper, Spinner, Textarea } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useBasket } from '@/lib/basket';
import { slotLabel } from '@/lib/labels';
import { useMe } from '@/lib/queries/auth';
import { useMeta } from '@/lib/queries/meta';
import { useCreateMyReservation } from '@/lib/queries/my';
import { usePublicAvailability } from '@/lib/queries/public';

export default function BasketPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const meta = useMeta();
  const me = useMe();
  const basket = useBasket(slug);
  const availability = usePublicAvailability(basket.basket.date);
  const createReservation = useCreateMyReservation();
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState<number | null>(null);

  if (!meta.data || !basket.loaded) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const slot = meta.data.slots.find((candidate) => candidate.id === basket.basket.slotId);
  const lines = basket.basket.lines;
  const productOf = (productId: string) =>
    availability.data?.products.find((product) => product.productId === productId);

  const availableOf = (productId: string) => {
    const product = productOf(productId);
    return product?.slots.find((candidate) => candidate.slotId === basket.basket.slotId)?.available ?? 0;
  };

  const total = lines.reduce((sum, line) => {
    const product = productOf(line.productId);
    return sum + line.quantity * (product?.priceHalers ?? 0);
  }, 0);
  const totalQty = lines.reduce((sum, line) => sum + line.quantity, 0);
  const maxLineQty = meta.data.settings.onlineMaxLineQty;
  const maxTotalQty = meta.data.settings.onlineMaxTotalQty;

  const submit = () => {
    setMessage(null);
    if (!me.data) {
      router.push(`/${slug}/prihlaseni?next=${encodeURIComponent(`/${slug}/kosik`)}`);
      return;
    }
    const input: MyReservationInput = {
      date: basket.basket.date,
      slotId: basket.basket.slotId,
      lines: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      note: note || undefined,
    };
    createReservation.mutate(input, {
      onSuccess: (created) => {
        setSuccess(created.number);
        basket.clear();
      },
      onError: (error) => {
        if (!(error instanceof ApiError)) {
          setMessage('Rezervaci se nepodařilo odeslat.');
          return;
        }
        if (error.code === 'NOT_AVAILABLE') {
          const items = (error.details as { items?: { productId: string; maxAvailable: number }[] })?.items ?? [];
          setMessage(
            items
              .map((item) => {
                const product = productOf(item.productId);
                return `${product?.name ?? item.productId}: k dispozici jen ${item.maxAvailable} ks`;
              })
              .join(', ') || error.message,
          );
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

  if (success !== null) {
    const email = me.data?.customer?.email;
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Košík" />
        <Alert tone="ok">
          Rezervace č. {success} byla přijata.{email ? ' Potvrzení jsme poslali na e-mail.' : ''}
        </Alert>
        <Link
          href={`/${slug}/moje-rezervace`}
          className="flex min-h-11 w-fit items-center rounded-md bg-brand-600 px-4 text-base text-white hover:bg-brand-700"
        >
          Moje rezervace
        </Link>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader title="Košík" />
        <EmptyState title="Košík je prázdný">
          <Link href={`/${slug}`} className="text-brand-700 underline">
            Zpět na nabídku
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Košík" />
      <Card>
        <p className="text-sm text-neutral-600">
          {basket.basket.date && slot
            ? `${basket.basket.date} · ${slotLabel(slot.startMinute, slot.endMinute)}`
            : 'Vyberte den a okno v nabídce.'}
        </p>
        <ul className="mt-3 space-y-3">
          {lines.map((line) => {
            const product = productOf(line.productId);
            const available = availableOf(line.productId);
            const otherQty = totalQty - line.quantity;
            const maxForLine = Math.max(
              0,
              Math.min(available, maxLineQty, maxTotalQty - otherQty),
            );
            return (
              <li key={line.productId} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-base font-medium">{product?.name ?? line.productId}</span>
                  <QuantityStepper
                    value={line.quantity}
                    min={0}
                    max={maxForLine}
                    ariaLabel={product?.name ?? line.productId}
                    onChange={(quantity) => basket.setQuantity(line.productId, quantity)}
                  />
                </div>
                {line.quantity > available ? (
                  <p className="text-sm text-bad-600">
                    Nyní k dispozici jen {available} ks.
                  </p>
                ) : null}
                <p className="text-sm text-neutral-500">
                  {formatCzk(line.quantity * (product?.priceHalers ?? 0))}
                </p>
              </li>
            );
          })}
        </ul>
        {totalQty > maxTotalQty ? (
          <Alert tone="bad">
            Košík překračuje limit {maxTotalQty} ks. Snižte prosím množství.
          </Alert>
        ) : null}
        <p className="mt-4 text-lg font-semibold">Celkem: {formatCzk(total)}</p>
      </Card>

      <Card className="space-y-3">
        <Field label="Poznámka" htmlFor="basket-note">
          <Textarea id="basket-note" value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {message ? <Alert tone="bad">{message}</Alert> : null}
        <Button size="lg" loading={createReservation.isPending} onClick={submit}>
          Odeslat rezervaci
        </Button>
      </Card>
    </div>
  );
}
