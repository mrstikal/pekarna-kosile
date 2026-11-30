'use client';

import type { ReservationDetailDto } from '@bakery/contracts';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Dialog, QuantityStepper, Select } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useAvailability } from '@/lib/queries/availability';
import { useUpdateReservationLines } from '@/lib/queries/reservations';

export function EditLinesDialog({
  open,
  onClose,
  reservation,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  reservation: ReservationDetailDto | undefined;
  onSaved: () => void;
}) {
  const availability = useAvailability(reservation?.date ?? '', Boolean(reservation?.date));
  const update = useUpdateReservationLines(reservation?.id ?? '');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [selectedProduct, setSelectedProduct] = useState('');
  const [error, setError] = useState<string | null>(null);
  const seededKey = useRef<string | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    if (!open) {
      seededKey.current = null;
      dirty.current = false;
      return;
    }
    if (!reservation) {
      return;
    }
    if (seededKey.current === reservation.id && dirty.current) {
      return;
    }
    const next: Record<string, number> = {};
    for (const line of reservation.lines) {
      next[line.productId] = (next[line.productId] ?? 0) + line.quantity;
    }
    setQuantities(next);
    setSelectedProduct('');
    setError(null);
    seededKey.current = reservation.id;
    dirty.current = false;
  }, [open, reservation]);

  const nameOf = (productId: string) =>
    reservation?.lines.find((line) => line.productId === productId)?.productName ??
    availability.data?.products.find((product) => product.productId === productId)?.name ??
    productId;

  const save = () => {
    if (!reservation) {
      return;
    }
    const lines = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    if (lines.length === 0) {
      setError('Rezervace musí obsahovat alespoň jednu položku.');
      return;
    }
    update.mutate(
      { lines },
      {
        onSuccess: () => {
          onSaved();
          onClose();
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Uložení se nepovedlo.'),
      },
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title="Upravit položky">
      <div className="space-y-4">
        {Object.entries(quantities).map(([productId, quantity]) => (
          <div key={productId} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-base">{nameOf(productId)}</span>
            <QuantityStepper
              value={quantity}
              max={2000}
              onChange={(value) => {
                dirty.current = true;
                setQuantities((current) => ({ ...current, [productId]: value }));
              }}
            />
          </div>
        ))}
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Select
              aria-label="Přidat výrobek"
              value={selectedProduct}
              onChange={(event) => {
                const productId = event.target.value;
                if (!productId) {
                  return;
                }
                dirty.current = true;
                setQuantities((current) => ({ ...current, [productId]: current[productId] ?? 1 }));
                setSelectedProduct('');
              }}
            >
              <option value="">Přidat výrobek</option>
              {(availability.data?.products ?? [])
                .filter((product) => !(product.productId in quantities))
                .map((product) => (
                  <option key={product.productId} value={product.productId}>
                    {product.name}
                  </option>
                ))}
            </Select>
          </div>
        </div>
        {error ? <Alert tone="bad">{error}</Alert> : null}
        <div className="flex gap-2">
          <Button loading={update.isPending} onClick={save}>
            Uložit
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Zavřít
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
