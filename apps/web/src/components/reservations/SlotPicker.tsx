'use client';

import type { AvailabilityDto } from '@bakery/contracts';
import { slotLabel } from '@/lib/labels';
import { useMeta } from '@/lib/queries/meta';

export function SlotPicker({
  date,
  slotId,
  onChange,
  availability,
}: {
  date: string;
  slotId: string;
  onChange: (slotId: string) => void;
  availability?: AvailabilityDto;
}) {
  const meta = useMeta();
  if (!meta.data) {
    return null;
  }
  const today = meta.data.now.date;
  const nowMinute = meta.data.now.minute;

  return (
    <div className="flex flex-wrap gap-2">
      {meta.data.slots.map((slot) => {
        const passed = date === today && slot.endMinute <= nowMinute;
        let available = 1;
        if (availability) {
          available = 0;
          for (const product of availability.products) {
            const productSlot = product.slots.find((candidate) => candidate.slotId === slot.id);
            available = Math.max(available, productSlot?.available ?? 0);
          }
        }
        const disabled = passed || available === 0;
        return (
          <button
            key={slot.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(slot.id)}
            className={`min-h-11 rounded-md border px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              slot.id === slotId
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-brand-100 bg-white text-brand-700 hover:bg-brand-50'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {slotLabel(slot.startMinute, slot.endMinute)}
          </button>
        );
      })}
    </div>
  );
}
