'use client';

import type { AvailabilityDto } from '@bakery/contracts';
import { slotLabel } from '@/lib/labels';
import { useMeta } from '@/lib/queries/meta';

export function PortalSlotPicker({
  slotId,
  onChange,
  availability,
}: {
  slotId: string;
  onChange: (slotId: string) => void;
  availability: AvailabilityDto | undefined;
}) {
  const meta = useMeta();
  if (!meta.data) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {meta.data.slots.map((slot) => {
        let available = 1;
        if (availability) {
          available = 0;
          for (const product of availability.products) {
            available = Math.max(
              available,
              product.slots.find((candidate) => candidate.slotId === slot.id)?.available ?? 0,
            );
          }
        }
        const disabled = available === 0;
        return (
          <button
            key={slot.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(slot.id)}
            className={`min-h-11 rounded-md border px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              slot.id === slotId
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {slotLabel(slot.startMinute, slot.endMinute)}
          </button>
        );
      })}
    </div>
  );
}
