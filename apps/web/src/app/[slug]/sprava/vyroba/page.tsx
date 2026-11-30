'use client';

import type { PlanItemViewDto } from '@bakery/contracts';
import {
  addDays,
  formatDateShortCs,
  formatMinute,
  toBusinessMoment,
} from '@bakery/domain';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Dialog, Input, PageHeader, Tabs } from '@/components/ui';
import { PlanItemsTable } from '@/components/production/PlanItemsTable';
import { TaskList } from '@/components/production/TaskList';
import { Timeline } from '@/components/production/Timeline';
import { UsageBars } from '@/components/production/UsageBars';
import { WalkinOverrideDialog } from '@/components/production/WalkinOverrideDialog';
import { ApiError } from '@/lib/api';
import { useMe } from '@/lib/queries/auth';
import { useMeta } from '@/lib/queries/meta';
import { useStaffWorkday } from '@/lib/workday';
import {
  useCheckTask,
  useClosePlan,
  usePlan,
  useReleaseWalkin,
  useSetWalkinOverrides,
} from '@/lib/queries/plans';

const TABS = [
  { id: 'ulohy', label: 'Úkoly' },
  { id: 'osa', label: 'Časová osa' },
  { id: 'polozky', label: 'Položky' },
];

export default function ProductionPage() {
  const { slug } = useParams<{ slug: string }>();
  const meta = useMeta();
  const me = useMe();
  const workday = useStaffWorkday();
  const [date, setDate] = useState('');
  const [tab, setTab] = useState('ulohy');
  const [editing, setEditing] = useState<PlanItemViewDto | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const plan = usePlan(date);
  const closePlan = useClosePlan(date);
  const releaseWalkin = useReleaseWalkin(date);
  const setOverrides = useSetWalkinOverrides(date);
  const checkTask = useCheckTask(date);

  useEffect(() => {
    if (workday && !date) {
      setDate(workday.defaultDate);
    }
  }, [workday, date]);

  const waves = useMemo(
    () => (meta.data?.waves ?? []).map((wave) => ({ id: wave.id, name: wave.name })),
    [meta.data],
  );

  if (!meta.data || !date || !me.data) {
    return null;
  }

  const today = meta.data.now.date;
  const role = me.data.role;
  const canCheckTasks = role === 'OWNER' || role === 'BAKER';
  const view = plan.data;
  const closed = view?.normalCycle ?? null;
  const stateLine = closed
    ? (() => {
        const moment = toBusinessMoment(new Date(closed.closedAt));
        return `Plán uzavřen ${formatDateShortCs(moment.date)} v ${formatMinute(moment.minute)}`;
      })()
    : `Plán je otevřený – uzávěrka ${formatDateShortCs(addDays(date, -1))} v ${formatMinute(
        meta.data.settings.planCutoffMinute,
      )}`;
  const canRelease =
    (role === 'OWNER' || role === 'STAFF') && date === today && closed !== null;

  const changeDate = (next: string) => {
    setDate(next);
    setNotice(null);
    setError(null);
    if (editing) {
      setEditing(null);
    }
  };

  const showError = (err: unknown) => {
    setError(err instanceof ApiError ? err.message : 'Operace se nepodařila.');
  };

  const saveOverrides = (items: { productId: string; waveId: string; quantity: number | null }[]) => {
    setError(null);
    setOverrides.mutate(
      { items },
      {
        onSuccess: () => setEditing(null),
        onError: showError,
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Výroba"
        actions={
          <Link
            href={`/${slug}/sprava/vyroba/tisk?date=${date}`}
            className="flex min-h-11 items-center rounded-md border border-brand-500 bg-white px-4 text-base text-brand-700 hover:bg-brand-50"
          >
            Tisk
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {workday?.hideToday ? null : (
          <Button variant={date === today ? 'primary' : 'secondary'} onClick={() => changeDate(today)}>
            Dnes
          </Button>
        )}
        <Button
          variant={date === addDays(today, 1) ? 'primary' : 'secondary'}
          onClick={() => changeDate(addDays(today, 1))}
        >
          Zítra
        </Button>
        <Button
          variant={date === addDays(today, 2) ? 'primary' : 'secondary'}
          onClick={() => changeDate(addDays(today, 2))}
        >
          Pozítří
        </Button>
        <Input
          type="date"
          aria-label="Datum"
          value={date}
          onChange={(event) => changeDate(event.target.value)}
          className="w-44"
        />
      </div>

      <p className="text-base text-neutral-700">{stateLine}</p>

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}
      {plan.isError ? <Alert tone="bad">Plán se nepodařilo načíst.</Alert> : null}
      {(view?.warnings ?? []).map((warning, index) => (
        <Alert key={`${warning.code}-${index}`} tone={warning.code === 'OVER_CAPACITY' ? 'bad' : 'warn'}>
          {warning.message}
        </Alert>
      ))}

      <div className="flex flex-wrap gap-2">
        {view?.canClose ? (
          <Button onClick={() => setConfirmClose(true)}>Uzavřít plán a připravit objednávku</Button>
        ) : null}
        {canRelease ? (
          <Button variant="secondary" onClick={() => setConfirmRelease(true)}>
            Uvolnit ochranu pultu
          </Button>
        ) : null}
        {view?.orderId && (role === 'OWNER' || role === 'BAKER') ? (
          <Link
            href={`/${slug}/sprava/objednavky/${view.orderId}`}
            className="flex min-h-11 items-center rounded-md border border-brand-500 bg-white px-4 text-base text-brand-700 hover:bg-brand-50"
          >
            Zobrazit objednávku
          </Link>
        ) : null}
      </div>

      {view ? <UsageBars waves={waves} usage={view.ovenUsage} labor={view.labor} /> : null}

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {view && tab === 'ulohy' ? (
        <TaskList
          tasks={view.tasks}
          waves={waves}
          readOnly={!canCheckTasks}
          onToggle={(task, checked) =>
            checkTask.mutate({ taskKey: task.key, checked }, { onError: showError })
          }
        />
      ) : null}
      {view && tab === 'osa' ? <Timeline tasks={view.tasks} usage={view.ovenUsage} /> : null}
      {view && tab === 'polozky' ? (
        <PlanItemsTable
          items={view.items}
          waves={waves}
          isOwner={role === 'OWNER'}
          onEdit={setEditing}
        />
      ) : null}
      {!view && !plan.isError ? <p className="text-base text-neutral-600">Načítání plánu…</p> : null}

      <WalkinOverrideDialog
        open={editing !== null}
        item={editing}
        items={view?.items ?? []}
        waves={waves}
        saving={setOverrides.isPending}
        onClose={() => setEditing(null)}
        onSave={saveOverrides}
        onClear={() => {
          if (!editing || !view) {
            return;
          }
          const items = view.items
            .filter((row) => row.productId === editing.productId && row.state === 'OPEN')
            .map((row) => ({ productId: row.productId, waveId: row.waveId, quantity: null }));
          saveOverrides(items);
        }}
      />

      <Dialog open={confirmClose} onClose={() => setConfirmClose(false)} title="Uzavřít plán">
        <p className="text-base">
          Uzavřít plán na {formatDateShortCs(date)} a připravit objednávku surovin?
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            loading={closePlan.isPending}
            onClick={() => {
              setError(null);
              closePlan.mutate(undefined, {
                onSuccess: () => {
                  setConfirmClose(false);
                  setNotice('Plán uzavřen. Objednávka surovin byla vytvořena.');
                },
                onError: (err) => {
                  setConfirmClose(false);
                  showError(err);
                },
              });
            }}
          >
            Uzavřít plán
          </Button>
          <Button variant="ghost" onClick={() => setConfirmClose(false)}>
            Zpět
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={confirmRelease}
        onClose={() => setConfirmRelease(false)}
        title="Uvolnit ochranu pultu"
      >
        <p className="text-base">
          Uvolnit ochranu pultu pro dnešní den? Volné množství se nabídne zákazníkům bez rezervace.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            loading={releaseWalkin.isPending}
            onClick={() => {
              setError(null);
              releaseWalkin.mutate(undefined, {
                onSuccess: () => {
                  setConfirmRelease(false);
                  setNotice('Ochrana pultu byla uvolněna.');
                },
                onError: (err) => {
                  setConfirmRelease(false);
                  showError(err);
                },
              });
            }}
          >
            Uvolnit ochranu
          </Button>
          <Button variant="ghost" onClick={() => setConfirmRelease(false)}>
            Zpět
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
