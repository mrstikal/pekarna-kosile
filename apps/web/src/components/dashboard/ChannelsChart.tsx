'use client';

import type { DashboardChannelWeekDto } from '@bakery/contracts';
import { Card } from '@/components/ui';

const BAR_HEIGHT = 160;

function weekLabel(weekStart: string): string {
  const [, month, day] = weekStart.split('-');
  return `${Number(day)}. ${Number(month)}.`;
}

export function ChannelsChart({ channels }: { channels: DashboardChannelWeekDto[] }) {
  const max = Math.max(
    1,
    ...channels.map((week) => week.online + week.phone + week.standing),
  );
  const height = (value: number) => Math.round((value / max) * BAR_HEIGHT);

  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold text-brand-700">Rezervace podle kanálu</h2>
      <div className="flex items-end gap-1 overflow-x-auto pb-1">
        {channels.map((week) => {
          const total = week.online + week.phone + week.standing;
          return (
            <div key={week.weekStart} className="flex min-w-8 flex-1 flex-col items-center gap-1">
              <div
                className="flex w-full flex-col-reverse"
                style={{ height: BAR_HEIGHT }}
                title={`${weekLabel(week.weekStart)}: ${total}`}
              >
                <div className="w-full bg-brand-600" style={{ height: height(week.online) }} />
                <div className="w-full bg-accent-500" style={{ height: height(week.phone) }} />
                <div className="w-full bg-brand-100" style={{ height: height(week.standing) }} />
              </div>
              <span className="text-xs tabular-nums text-neutral-600">
                {weekLabel(week.weekStart)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-neutral-700">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-brand-600" /> Online
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-accent-500" /> Telefon
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded bg-brand-100" /> Stálá
        </span>
      </div>
    </Card>
  );
}
