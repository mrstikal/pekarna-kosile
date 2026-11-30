'use client';

import type { PlanOvenUsageDto, PlanTaskDto } from '@bakery/contracts';
import { formatMinute } from '@bakery/domain';

interface TimelineProps {
  tasks: PlanTaskDto[];
  usage: PlanOvenUsageDto[];
}

const START_MINUTE = 180;
const END_MINUTE = 930;
const PX_PER_MINUTE = 2;
const CHART_WIDTH = (END_MINUTE - START_MINUTE) * PX_PER_MINUTE;
const ROW_HEIGHT = 48;
const TICK_MINUTES: number[] = [];
for (let minute = START_MINUTE; minute <= END_MINUTE; minute += 60) {
  TICK_MINUTES.push(minute);
}

interface TimelineRow {
  id: string;
  label: string;
  tasks: PlanTaskDto[];
}

function buildRows(tasks: PlanTaskDto[], usage: PlanOvenUsageDto[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  const mixerIds: string[] = [];
  for (const task of tasks) {
    if (task.kind === 'MIX' && task.resourceId && !mixerIds.includes(task.resourceId)) {
      mixerIds.push(task.resourceId);
    }
  }
  mixerIds.forEach((resourceId, index) => {
    rows.push({
      id: `mix-${resourceId}`,
      label: `Hnětač ${index + 1}`,
      tasks: tasks.filter((task) => task.kind === 'MIX' && task.resourceId === resourceId),
    });
  });

  const resourceNames = new Map<string, string>();
  for (const entry of usage) {
    if (!resourceNames.has(entry.resourceId)) {
      resourceNames.set(entry.resourceId, entry.resourceName);
    }
  }
  for (const [resourceId, name] of resourceNames) {
    rows.push({
      id: `bake-${resourceId}`,
      label: name,
      tasks: tasks.filter((task) => task.kind === 'BAKE' && task.resourceId === resourceId),
    });
  }
  return rows;
}

export function Timeline({ tasks, usage }: TimelineProps) {
  const rows = buildRows(tasks, usage);
  if (rows.length === 0) {
    return <p className="text-base text-neutral-600">Žádné úkoly v časové ose.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
      <div style={{ minWidth: 160 + CHART_WIDTH }}>
        <div className="flex border-b border-brand-100 bg-brand-50">
          <div className="w-40 shrink-0 px-3 py-2 text-sm font-semibold text-neutral-700">Prostředek</div>
          <div className="relative" style={{ width: CHART_WIDTH, height: 32 }}>
            {TICK_MINUTES.map((minute) => (
              <span
                key={minute}
                className="absolute top-2 text-xs tabular-nums text-neutral-600"
                style={{ left: (minute - START_MINUTE) * PX_PER_MINUTE }}
              >
                {formatMinute(minute)}
              </span>
            ))}
          </div>
        </div>
        {rows.map((row) => (
          <div key={row.id} className="flex border-b border-brand-100 last:border-b-0">
            <div className="w-40 shrink-0 px-3 py-2 text-sm text-neutral-800">{row.label}</div>
            <div className="relative" style={{ width: CHART_WIDTH, height: ROW_HEIGHT }}>
              {TICK_MINUTES.map((minute) => (
                <span
                  key={minute}
                  className="absolute top-0 h-full border-l border-brand-50"
                  style={{ left: (minute - START_MINUTE) * PX_PER_MINUTE }}
                />
              ))}
              {row.tasks.map((task) => {
                const left = Math.max(0, (task.startMinute - START_MINUTE) * PX_PER_MINUTE);
                const width = Math.max(
                  2,
                  (Math.min(task.endMinute, END_MINUTE) - Math.max(task.startMinute, START_MINUTE)) *
                    PX_PER_MINUTE,
                );
                return (
                  <div
                    key={task.key}
                    title={`${task.title}${task.detail ? ` – ${task.detail}` : ''}`}
                    className="absolute top-1 overflow-hidden whitespace-nowrap rounded bg-brand-100 px-1 py-1 text-xs text-brand-700"
                    style={{ left, width, height: ROW_HEIGHT - 8 }}
                  >
                    {task.title}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
