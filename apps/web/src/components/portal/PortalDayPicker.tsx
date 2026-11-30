'use client';

import { dayLabel, CLOSED_REASON_LABELS } from '@/lib/labels';
import { usePublicDays } from '@/lib/queries/public';

export function PortalDayPicker({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const days = usePublicDays();
  if (!days.data) {
    return null;
  }
  const today = days.data[0]?.date ?? '';
  const tomorrow = days.data[1]?.date ?? '';

  return (
    <div className="flex flex-wrap gap-2">
      {days.data.map((day) => {
        const title = day.isOpen
          ? undefined
          : (day.holidayName ?? CLOSED_REASON_LABELS[day.reason ?? ''] ?? 'Zavřeno');
        return (
          <button
            key={day.date}
            type="button"
            disabled={!day.isOpen}
            title={title}
            onClick={() => onChange(day.date)}
            className={`min-h-11 rounded-md border px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              day.date === date
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {dayLabel(day.date, today, tomorrow)}
          </button>
        );
      })}
    </div>
  );
}
