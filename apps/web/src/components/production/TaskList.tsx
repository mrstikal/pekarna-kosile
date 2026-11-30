'use client';

import type { PlanTaskDto } from '@bakery/contracts';
import { formatMinute } from '@bakery/domain';
import { useEffect, useState } from 'react';
import { Badge, Checkbox } from '@/components/ui';

interface TaskListProps {
  tasks: PlanTaskDto[];
  waves: { id: string; name: string }[];
  onToggle?: (task: PlanTaskDto, checked: boolean) => void;
  readOnly?: boolean;
}

const PREP_GROUP_ID = '__prep__';

function sortTasks(tasks: PlanTaskDto[]): PlanTaskDto[] {
  return [...tasks].sort((a, b) =>
    a.startMinute !== b.startMinute
      ? a.startMinute - b.startMinute
      : a.title.localeCompare(b.title, 'cs'),
  );
}

export function TaskList({ tasks, waves, onToggle, readOnly = false }: TaskListProps) {
  const [pendingChecks, setPendingChecks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setPendingChecks({});
  }, [tasks]);

  const groups = waves
    .map((wave) => ({
      id: wave.id,
      label: wave.name,
      tasks: sortTasks(tasks.filter((task) => task.waveId === wave.id && task.kind !== 'PREP')),
    }))
    .filter((group) => group.tasks.length > 0);
  const prepTasks = sortTasks(tasks.filter((task) => task.kind === 'PREP'));
  if (prepTasks.length > 0) {
    groups.push({ id: PREP_GROUP_ID, label: 'Příprava na zítřek', tasks: prepTasks });
  }

  if (groups.length === 0) {
    return <p className="text-base text-neutral-600">Žádné úkoly.</p>;
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.id}>
          <h2 className="mb-1 text-lg font-semibold text-brand-700">{group.label}</h2>
          <div className="rounded-lg border border-brand-100 bg-white">
            {group.tasks.map((task) => {
              const time = formatMinute(task.startMinute);
              const checked = pendingChecks[task.key] ?? task.checked;
              return (
                <label
                  key={task.key}
                  className="flex min-h-14 items-center gap-3 border-b border-brand-100 px-3 text-lg last:border-b-0"
                >
                  {readOnly ? null : (
                    <Checkbox
                      checked={checked}
                      aria-label={`${time} ${task.title}`}
                      onChange={(event) => {
                        const next = event.target.checked;
                        setPendingChecks((current) => ({ ...current, [task.key]: next }));
                        onToggle?.(task, next);
                      }}
                    />
                  )}
                  <span className="w-14 shrink-0 tabular-nums text-neutral-700">{time}</span>
                  <span className="min-w-0 flex-1">
                    <span className={checked ? 'text-neutral-500 line-through' : ''}>{task.title}</span>
                    {checked ? (
                      <span className="ml-2 inline-block align-middle">
                        <Badge tone="ok">Hotovo</Badge>
                      </span>
                    ) : null}
                    {task.detail ? (
                      <span className="block text-sm text-neutral-500">{task.detail}</span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
