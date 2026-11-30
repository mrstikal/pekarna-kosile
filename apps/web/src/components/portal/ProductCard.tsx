'use client';

import type { PublicProductDto } from '@bakery/contracts';
import { formatQuantity } from '@bakery/domain';
import { useState } from 'react';
import { Button, Card, MoneyText, QuantityStepper } from '@/components/ui';
import { AvailabilityBadge } from './AvailabilityBadge';
import { AllergenList } from './AllergenList';

export function ProductCard({
  product,
  available,
  reason,
  maxLineQty,
  onAdd,
}: {
  product: PublicProductDto;
  available: number;
  reason: string | null;
  maxLineQty: number;
  onAdd: (productId: string, quantity: number) => void;
}) {
  const max = Math.max(0, Math.min(available, maxLineQty));
  const [quantity, setQuantity] = useState(1);
  const value = max === 0 ? 0 : Math.min(Math.max(quantity, 1), max);

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-neutral-900">{product.name}</h3>
          <p className="text-sm text-neutral-500">{formatQuantity(product.weightG, 'g')}</p>
        </div>
        <MoneyText halers={product.priceHalers} />
      </div>
      <p className="mt-2 text-base text-neutral-700">{product.description}</p>
      <AllergenList codes={product.allergens} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <AvailabilityBadge available={available} reason={reason} />
        <QuantityStepper
          value={value}
          max={max}
          disabled={max === 0}
          onChange={setQuantity}
          ariaLabel={product.name}
        />
        <Button disabled={max === 0} onClick={() => onAdd(product.id, value)}>
          Přidat do košíku
        </Button>
      </div>
    </Card>
  );
}
