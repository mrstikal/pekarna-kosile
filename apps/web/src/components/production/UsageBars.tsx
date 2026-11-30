'use client';

import type { PlanOvenUsageDto } from '@bakery/contracts';
import { Card } from '@/components/ui';

interface UsageBarsProps {
  waves: { id: string; name: string }[];
  usage: PlanOvenUsageDto[];
  labor?: { usedMinutes: number; availableMinutes: number };
  laborPercent?: number;
}

function toneClass(ratio: number): string {
  if (ratio > 1) {
    return 'bg-bad-600';
  }
  if (ratio >= 0.8) {
    return 'bg-warn-600';
  }
  return 'bg-ok-600';
}

function UsageBar({
  label,
  usedMinutes = 0,
  availableMinutes = 0,
  percentOverride,
}: {
  label: string;
  usedMinutes?: number;
  availableMinutes?: number;
  percentOverride?: number;
}) {
  const ratio =
    percentOverride !== undefined
      ? percentOverride / 100
      : availableMinutes > 0
        ? usedMinutes / availableMinutes
        : usedMinutes > 0
          ? 1
          : 0;
  const percent = percentOverride ?? Math.round(ratio * 100);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-base text-neutral-800">{label}</span>
        <span className="text-sm tabular-nums text-neutral-600">
          {percentOverride !== undefined
            ? `${percent} %`
            : `${usedMinutes} / ${availableMinutes} min (${percent} %)`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, percent)}
        className="h-3 w-full overflow-hidden rounded-full bg-brand-100"
      >
        <div
          className={`h-full rounded-full ${toneClass(ratio)}`}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
    </div>
  );
}

export function UsageBars({ waves, usage, labor, laborPercent }: UsageBarsProps) {
  const groups = waves
    .map((wave) => ({ wave, entries: usage.filter((entry) => entry.waveId === wave.id) }))
    .filter((group) => group.entries.length > 0);

  return (
    <Card className="space-y-4">
      {groups.map((group) => (
        <div key={group.wave.id} className="space-y-2">
          <h2 className="text-lg font-semibold text-brand-700">{group.wave.name}</h2>
          {group.entries.map((entry) => (
            <UsageBar
              key={`${entry.waveId}-${entry.resourceId}`}
              label={entry.resourceName}
              usedMinutes={entry.usedMinutes}
              availableMinutes={entry.availableMinutes}
            />
          ))}
        </div>
      ))}
      {labor || laborPercent !== undefined ? (
        <div className="space-y-2 border-t border-brand-100 pt-3">
          <h2 className="text-lg font-semibold text-brand-700">Práce pekařů</h2>
          {laborPercent !== undefined ? (
            <UsageBar label="Práce pekařů" percentOverride={laborPercent} />
          ) : labor ? (
            <UsageBar
              label="Práce pekařů"
              usedMinutes={labor.usedMinutes}
              availableMinutes={labor.availableMinutes}
            />
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
