'use client';

import { addDays } from '@bakery/domain';
import { useState } from 'react';
import { Alert, PageHeader, Tabs } from '@/components/ui';
import { RequireRole } from '@/components/auth/RequireRole';
import { CalendarTab } from '@/components/operations/CalendarTab';
import { MachinesTab } from '@/components/operations/MachinesTab';
import { SettingsForm } from '@/components/operations/SettingsForm';
import { ShiftsTab } from '@/components/operations/ShiftsTab';
import { WavesSlotsTab } from '@/components/operations/WavesSlotsTab';
import { ApiError } from '@/lib/api';
import { useMeta } from '@/lib/queries/meta';
import { useCalendar } from '@/lib/queries/calendar';
import {
  useDeleteException,
  useOperations,
  useUpdateBakeProgram,
  useUpdateResource,
  useUpdateSettings,
  useUpdateShifts,
  useUpdateSlots,
  useUpdateWave,
  useUpsertException,
} from '@/lib/queries/operations';

const TABS = [
  { id: 'nastaveni', label: 'Nastavení' },
  { id: 'kalendar', label: 'Kalendář' },
  { id: 'smeny', label: 'Směny' },
  { id: 'vlny', label: 'Vlny a okna' },
  { id: 'stroje', label: 'Stroje' },
];

function OperationsContent() {
  const meta = useMeta();
  const operations = useOperations();
  const calendar = useCalendar(
    meta.data?.now.date ?? '',
    meta.data ? addDays(meta.data.now.date, 60) : '',
    Boolean(meta.data),
  );
  const updateSettings = useUpdateSettings();
  const updateShifts = useUpdateShifts();
  const updateSlots = useUpdateSlots();
  const updateWave = useUpdateWave();
  const updateResource = useUpdateResource();
  const updateBakeProgram = useUpdateBakeProgram();
  const upsertException = useUpsertException();
  const deleteException = useDeleteException();

  const [tab, setTab] = useState('nastaveni');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!meta.data || !operations.data) {
    return operations.isError ? <Alert tone="bad">Provoz se nepodařilo načíst.</Alert> : null;
  }

  const showError = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : 'Uložení se nepodařilo.');

  return (
    <div className="space-y-4">
      <PageHeader title="Provoz" />
      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}

      {tab === 'nastaveni' ? (
        <SettingsForm
          settings={operations.data.settings}
          saving={updateSettings.isPending}
          error={null}
          onSave={(input) => {
            setError(null);
            setNotice(null);
            updateSettings.mutate(input, {
              onSuccess: () => setNotice('Nastavení uloženo.'),
              onError: showError,
            });
          }}
        />
      ) : null}

      {tab === 'kalendar' ? (
        <CalendarTab
          days={calendar.data ?? []}
          exceptions={operations.data.exceptions}
          saving={upsertException.isPending || deleteException.isPending}
          error={null}
          onAdd={(input) => {
            setError(null);
            setNotice(null);
            upsertException.mutate(input, {
              onSuccess: () => setNotice('Výjimka uložena.'),
              onError: showError,
            });
          }}
          onRemove={(date) => {
            setError(null);
            setNotice(null);
            deleteException.mutate(date, {
              onSuccess: () => setNotice('Výjimka odebrána.'),
              onError: showError,
            });
          }}
        />
      ) : null}

      {tab === 'smeny' ? (
        <ShiftsTab
          shifts={operations.data.shifts}
          saving={updateShifts.isPending}
          error={null}
          onSave={(shifts) => {
            setError(null);
            setNotice(null);
            updateShifts.mutate({ shifts }, {
              onSuccess: () => setNotice('Směny uloženy.'),
              onError: showError,
            });
          }}
        />
      ) : null}

      {tab === 'vlny' ? (
        <WavesSlotsTab
          waves={operations.data.waves}
          slots={operations.data.slots}
          savingWave={updateWave.isPending}
          savingSlots={updateSlots.isPending}
          error={null}
          onSaveWave={(id, input) => {
            setError(null);
            setNotice(null);
            updateWave.mutate({ id, input }, {
              onSuccess: () => setNotice('Vlna uložena.'),
              onError: showError,
            });
          }}
          onSaveSlots={(input) => {
            setError(null);
            setNotice(null);
            updateSlots.mutate(input, {
              onSuccess: () => setNotice('Výdejní okna uložena.'),
              onError: showError,
            });
          }}
        />
      ) : null}

      {tab === 'stroje' ? (
        <MachinesTab
          resources={operations.data.resources}
          programs={operations.data.bakePrograms}
          savingResource={updateResource.isPending}
          savingProgram={updateBakeProgram.isPending}
          error={null}
          onSaveResource={(id, input) => {
            setError(null);
            setNotice(null);
            updateResource.mutate({ id, input }, {
              onSuccess: () => setNotice('Stroj uložen.'),
              onError: showError,
            });
          }}
          onSaveProgram={(id, input) => {
            setError(null);
            setNotice(null);
            updateBakeProgram.mutate({ id, input }, {
              onSuccess: () => setNotice('Program uložen.'),
              onError: showError,
            });
          }}
        />
      ) : null}
    </div>
  );
}

export default function OperationsPage() {
  return (
    <RequireRole roles={['OWNER']}>
      <OperationsContent />
    </RequireRole>
  );
}
