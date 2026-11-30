'use client';

import type { PublicProductDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageHeader, Spinner, Alert, Button } from '@/components/ui';
import { ProductCard } from '@/components/portal/ProductCard';
import { PortalDayPicker } from '@/components/portal/PortalDayPicker';
import { PortalSlotPicker } from '@/components/portal/PortalSlotPicker';
import { useBasket } from '@/lib/basket';
import { CATEGORY_LABELS } from '@/lib/labels';
import { usePublicCatalog } from '@/lib/queries/catalog';
import { useMeta } from '@/lib/queries/meta';
import { usePublicAvailability } from '@/lib/queries/public';
import { usePublicWorkday } from '@/lib/workday';

const CATEGORY_ORDER: PublicProductDto['category'][] = ['BREAD', 'ROLLS', 'SWEET', 'SEASONAL'];

export default function CatalogPage() {
  const { slug } = useParams<{ slug: string }>();
  const meta = useMeta();
  const workday = usePublicWorkday();
  const catalog = usePublicCatalog();
  const basket = useBasket(slug);
  const [date, setDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const [basketError, setBasketError] = useState<string | null>(null);
  const availability = usePublicAvailability(date);

  useEffect(() => {
    if (!meta.data || !workday || !basket.loaded || date) {
      return;
    }
    // A basket from an earlier day (or from today after closing time) does not decide the default day.
    const initialDate =
      basket.basket.date && basket.basket.date >= workday.defaultDate ? basket.basket.date : workday.defaultDate;
    const initialSlot =
      basket.basket.date === initialDate && basket.basket.slotId
        ? basket.basket.slotId
        : (meta.data.slots[0]?.id ?? '');
    setDate(initialDate);
    setSlotId(initialSlot);
  }, [meta.data, workday, basket.loaded, basket.basket.date, basket.basket.slotId, date]);

  useEffect(() => {
    if (!meta.data || !availability.data || !slotId) {
      return;
    }
    const maxFor = (id: string) =>
      Math.max(
        0,
        ...availability.data!.products.map(
          (product) => product.slots.find((slot) => slot.slotId === id)?.available ?? 0,
        ),
      );
    if (maxFor(slotId) > 0) {
      return;
    }
    const first = meta.data.slots.find((slot) => maxFor(slot.id) > 0);
    if (first) {
      setSlotId(first.id);
    }
  }, [availability.data, meta.data, slotId]);

  const addToBasket = (productId: string, quantity: number) => {
    setBasketError(null);
    if (!basket.setDateSlot(date, slotId)) {
      return;
    }
    const latest = basket.basket;
    const sameSelection = latest.date === date && latest.slotId === slotId;
    const currentLines = sameSelection ? latest.lines : [];
    const existing = currentLines.find((line) => line.productId === productId)?.quantity ?? 0;
    const nextLine = existing + quantity;
    const nextTotal =
      currentLines.reduce((sum, line) => sum + line.quantity, 0) + quantity;
    if (nextLine > meta.data!.settings.onlineMaxLineQty) {
      setBasketError(
        `Online lze objednat nejvýše ${meta.data!.settings.onlineMaxLineQty} ks jednoho výrobku. Větší množství objednejte telefonicky.`,
      );
      return;
    }
    if (nextTotal > meta.data!.settings.onlineMaxTotalQty) {
      setBasketError(
        `Online lze objednat nejvýše ${meta.data!.settings.onlineMaxTotalQty} ks celkem. Větší objednávku vyřídíme telefonicky.`,
      );
      return;
    }
    basket.setQuantity(productId, nextLine);
  };

  if (meta.isError || catalog.isError) {
    return (
      <div className="space-y-3">
        <PageHeader title="Nabídka" />
        <Alert tone="bad">Nabídku se nepodařilo načíst.</Alert>
        <Button
          variant="secondary"
          onClick={() => {
            void meta.refetch();
            void catalog.refetch();
          }}
        >
          Zkusit znovu
        </Button>
      </div>
    );
  }

  if (meta.isPending || catalog.isPending || !meta.data || !catalog.data) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (availability.isError) {
    return (
      <div className="space-y-3">
        <PageHeader title="Nabídka" />
        <Alert tone="bad">Dostupnost se nepodařilo načíst. Zkuste to prosím znovu.</Alert>
        <Button variant="secondary" onClick={() => void availability.refetch()}>
          Zkusit znovu
        </Button>
      </div>
    );
  }

  if (availability.isPending || !availability.data) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const maxLineQty = meta.data.settings.onlineMaxLineQty;

  return (
    <div className="space-y-6">
      <PageHeader title="Nabídka" description="Vyberte den, výdejní okno a přidejte výrobky do košíku." />
      <div className="space-y-2">
        <PortalDayPicker hideToday={workday?.hideToday ?? false}
          date={date}
          onChange={(next) => {
            setDate(next);
            setSlotId(meta.data!.slots[0]?.id ?? '');
            setBasketError(null);
          }}
        />
        <PortalSlotPicker
          slotId={slotId}
          onChange={(next) => {
            setSlotId(next);
            setBasketError(null);
          }}
          availability={availability.data}
        />
      </div>

      {basketError ? <Alert tone="bad">{basketError}</Alert> : null}

      {catalog.data.length === 0 ? <Alert tone="info">Nabídka je prázdná.</Alert> : null}

      {CATEGORY_ORDER.map((category) => {
        const items = catalog.data!.filter((product) => product.category === category);
        if (items.length === 0) {
          return null;
        }
        return (
          <section key={category}>
            <h2 className="mb-3 text-xl font-semibold text-brand-700">{CATEGORY_LABELS[category]}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((product) => {
                const entry = availability.data?.products.find(
                  (candidate) => candidate.productId === product.id,
                );
                const available = entry?.slots.find((slot) => slot.slotId === slotId)?.available ?? 0;
                return (
                  <ProductCard
                    key={product.id}
                    product={product}
                    available={available}
                    reason={entry?.unavailableReason ?? null}
                    maxLineQty={maxLineQty}
                    onAdd={addToBasket}
                  />
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
