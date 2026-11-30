'use client';

import type { ProductDefaultInput } from '@bakery/contracts';

const WEEKDAYS: { value: number; label: string }[] = [
  { value: 1, label: 'Po' },
  { value: 2, label: 'Út' },
  { value: 3, label: 'St' },
  { value: 4, label: 'Čt' },
  { value: 5, label: 'Pá' },
  { value: 6, label: 'So' },
];

interface DefaultsGridProps {
  waves: { id: string; name: string }[];
  defaults: ProductDefaultInput[];
  onChange: (defaults: ProductDefaultInput[]) => void;
}

export function DefaultsGrid({ waves, defaults, onChange }: DefaultsGridProps) {
  const valueFor = (weekday: number, waveId: string) =>
    defaults.find((item) => item.weekday === weekday && item.waveId === waveId)?.quantity ?? 0;

  const setValue = (weekday: number, waveId: string, quantity: number) => {
    const exists = defaults.some((item) => item.weekday === weekday && item.waveId === waveId);
    const next = exists
      ? defaults.map((item) =>
          item.weekday === weekday && item.waveId === waveId ? { ...item, quantity } : item,
        )
      : [...defaults, { weekday, waveId, quantity }];
    onChange(next);
  };

  if (waves.length === 0) {
    return <p className="text-base text-neutral-600">Nejprve vyberte vlny pečení.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-brand-100">
      <table className="w-full border-collapse text-left text-base">
        <thead className="border-b border-brand-100 bg-brand-50">
          <tr>
            <th className="px-3 py-2 text-sm font-semibold text-neutral-700">Den</th>
            {waves.map((wave) => (
              <th key={wave.id} className="px-3 py-2 text-sm font-semibold text-neutral-700">
                {wave.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-100">
          {WEEKDAYS.map((day) => (
            <tr key={day.value}>
              <td className="px-3 py-2 font-medium text-neutral-800">{day.label}</td>
              {waves.map((wave) => (
                <td key={wave.id} className="px-3 py-2">
                  <input
                    aria-label={`${day.label} ${wave.name}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={valueFor(day.value, wave.id)}
                    onChange={(event) =>
                      setValue(day.value, wave.id, Math.max(0, Number(event.target.value) || 0))
                    }
                    className="min-h-11 w-24 rounded-md border border-neutral-300 bg-white px-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
