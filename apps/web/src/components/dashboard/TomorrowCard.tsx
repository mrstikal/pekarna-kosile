'use client';

import type { DashboardTomorrowDto } from '@bakery/contracts';
import { formatDateShortCs } from '@bakery/domain';
import Link from 'next/link';
import { Card } from '@/components/ui';
import { UsageBars } from '@/components/production/UsageBars';

export function TomorrowCard({ tomorrow, slug }: { tomorrow: DashboardTomorrowDto; slug: string }) {
  const waves = [
    ...new Map(tomorrow.ovenUsage.map((entry) => [entry.waveId, entry.waveName])).entries(),
  ].map(([id, name]) => ({ id, name }));
  const usage = tomorrow.ovenUsage.map((entry, index) => ({
    waveId: entry.waveId,
    resourceId: `${entry.waveId}-${index}`,
    resourceName: 'Vytížení',
    usedMinutes: entry.usedMinutes,
    availableMinutes: entry.availableMinutes,
  }));

  return (
    <Card className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-brand-700">
          Zítra – {formatDateShortCs(tomorrow.date)}
        </h2>
        <Link href={`/${slug}/sprava/vyroba`} className="text-base text-brand-700 underline">
          Výroba
        </Link>
      </div>
      <p className="text-base text-neutral-700">
        Plán: {tomorrow.cycleClosed ? 'uzavřen' : 'otevřen'} · upozornění:{' '}
        {tomorrow.warningCount}
      </p>
      <UsageBars
        waves={waves}
        usage={usage}
        laborPercent={Math.round(tomorrow.laborUsedPermille / 10)}
      />
    </Card>
  );
}
