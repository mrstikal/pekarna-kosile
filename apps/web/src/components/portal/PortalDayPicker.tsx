'use client';

import { dayLabel } from '@/lib/labels';
import { usePublicDays } from '@/lib/queries/public';

export function PortalDayPicker({
  date,
  onChange,
  hideToday = false,
}: {
  date: string;
  onChange: (date: string) => void;
  hideToday?: boolean;
}) {
  const days = usePublicDays();
  if (!days.data) {
    return null;
  }
  const today = days.data[0]?.date ?? '';
  const tomorrow = days.data[1]?.date ?? '';
  const openDays = days.data.filter((day) => day.isOpen && !(hideToday && day.date === today));

  return (
    <div className="flex flex-wrap gap-2">
      {openDays.map((day) => {
        return (
          <button
            key={day.date}
            type="button"
            onClick={() => onChange(day.date)}
            className={`min-h-11 rounded-md border px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              day.date === date
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-brand-100 bg-white text-brand-700 hover:bg-brand-50'
            }`}
          >
            {dayLabel(day.date, today, tomorrow)}
          </button>
        );
      })}
    </div>
  );
}
