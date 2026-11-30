'use client';

import { addDays } from '@bakery/domain';
import { dayLabel, CLOSED_REASON_LABELS } from '@/lib/labels';
import { useCalendar } from '@/lib/queries/calendar';
import { useMeta } from '@/lib/queries/meta';

export function DayPicker({
  date,
  onChange,
  hideToday = false,
}: {
  date: string;
  onChange: (date: string) => void;
  hideToday?: boolean;
}) {
  const meta = useMeta();
  const today = meta.data?.now.date ?? '';
  const to = meta.data ? addDays(today, meta.data.settings.horizonDays) : '';
  const calendar = useCalendar(today, to, Boolean(meta.data));
  const tomorrow = today ? addDays(today, 1) : '';

  if (!meta.data || !calendar.data) {
    return null;
  }
  const days = calendar.data.filter((day) => !(hideToday && day.date === today));

  return (
    <div className="flex flex-wrap gap-2">
      {days.map((day) => {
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
                : 'border-brand-100 bg-white text-brand-700 hover:bg-brand-50'
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {dayLabel(day.date, today, tomorrow)}
          </button>
        );
      })}
    </div>
  );
}
