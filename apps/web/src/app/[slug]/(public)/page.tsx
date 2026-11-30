'use client';

import type { PublicProductDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageHeader, Spinner, Alert } from '@/components/ui';
import { ProductCard } from '@/components/portal/ProductCard';
import { PortalDayPicker } from '@/components/portal/PortalDayPicker';
import { PortalSlotPicker } from '@/components/portal/PortalSlotPicker';
import { useBasket } from '@/lib/basket';
import { CATEGORY_LABELS } from '@/lib/labels';
import { usePublicCatalog } from '@/lib/queries/catalog';
import { useMeta } from '@/lib/queries/meta';
import { usePublicAvailability } from '@/lib/queries/public';

const CATEGORY_ORDER: PublicProductDto['category'][] = ['BREAD', 'ROLLS', 'SWEET', 'SEASONAL'];

export default function CatalogPage() {
  const { slug } = useParams<{ slug: string }>();
  const meta = useMeta();
  const catalog = usePublicCatalog();
  const basket = useBasket(slug);
  const [date, setDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const availability = usePublicAvailability(date);

  useEffect(() => {
    if (!meta.data || !basket.loaded || date) {
      return;
    }
    const initialDate = basket.basket.date || meta.data.now.date;
    const initialSlot =
      basket.basket.date === initialDate && basket.basket.slotId
        ? basket.basket.slotId
        : (meta.data.slots[0]?.id ?? '');
    setDate(initialDate);
    setSlotId(initialSlot);
  }, [meta.data, basket.loaded, basket.basket.date, basket.basket.slotId, date]);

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
    if (!basket.setDateSlot(date, slotId)) {
      return;
    }
    const latest = basket.basket;
    const existing = latest.date === date && latest.slotId === slotId
      ? (latest.lines.find((line) => line.productId === productId)?.quantity ?? 0)
      : 0;
    basket.setQuantity(productId, existing + quantity);
  };

  if (!meta.data || !catalog.data) {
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
        <PortalDayPicker
          date={date}
          onChange={(next) => {
            setDate(next);
            setSlotId(meta.data!.slots[0]?.id ?? '');
          }}
        />
        <PortalSlotPicker slotId={slotId} onChange={setSlotId} availability={availability.data} />
      </div>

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
