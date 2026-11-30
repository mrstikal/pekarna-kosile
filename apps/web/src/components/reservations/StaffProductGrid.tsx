'use client';

import type { AvailabilityDto } from '@bakery/contracts';
import { QuantityStepper, Spinner } from '@/components/ui';
import { CATEGORY_LABELS, unavailableReasonText } from '@/lib/labels';

const CATEGORY_ORDER: AvailabilityDto['products'][number]['category'][] = [
  'BREAD',
  'ROLLS',
  'SWEET',
  'SEASONAL',
];

export function StaffProductGrid({
  slotId,
  availability,
  quantities,
  onChange,
}: {
  slotId: string;
  availability: AvailabilityDto | undefined;
  quantities: Record<string, number>;
  onChange: (productId: string, quantity: number) => void;
}) {
  if (!availability) {
    return (
      <div className="flex justify-center py-6">
        <Spinner />
      </div>
    );
  }

  const sorted = [...availability.products].sort((a, b) => a.sortOrder - b.sortOrder);
  const rows = (category: AvailabilityDto['products'][number]['category']) =>
    sorted
      .filter((product) => product.category === category)
      .map((product) => ({
        product,
        available: product.slots.find((slot) => slot.slotId === slotId)?.available ?? 0,
      }));

  return (
    <div className="space-y-6">
      {CATEGORY_ORDER.map((category) => {
        const items = rows(category);
        if (items.length === 0) {
          return null;
        }
        return (
          <section key={category}>
            <h3 className="mb-2 text-lg font-semibold text-brand-700">{CATEGORY_LABELS[category]}</h3>
            <div className="divide-y divide-brand-100 rounded-md border border-brand-100 bg-white">
              {items.map(({ product, available }) => {
                const disabled = available === 0;
                return (
                  <div
                    key={product.productId}
                    aria-disabled={disabled}
                    className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2 ${
                      disabled ? 'opacity-50' : ''
                    }`}
                  >
                    <div>
                      <p className="text-base font-medium">{product.name}</p>
                      <p className="text-sm text-neutral-500">
                        {available > 0
                          ? `k dispozici ${available}`
                          : unavailableReasonText(product.unavailableReason)}
                      </p>
                    </div>
                    <QuantityStepper
                      value={quantities[product.productId] ?? 0}
                      max={Math.max(0, available)}
                      disabled={disabled}
                      onChange={(value) => onChange(product.productId, value)}
                      label="ks"
                      ariaLabel={product.name}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
