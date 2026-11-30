'use client';

import type { StandingOrderDto, StandingOrderInput } from '@bakery/contracts';
import { formatDateCs } from '@bakery/domain';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  PageHeader,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { RequireRole } from '@/components/auth/RequireRole';
import { ConflictsPanel } from '@/components/standing/ConflictsPanel';
import { StandingOrderForm } from '@/components/standing/StandingOrderForm';
import { ApiError } from '@/lib/api';
import { slotLabel } from '@/lib/labels';
import { useAvailability } from '@/lib/queries/availability';
import { useMeta } from '@/lib/queries/meta';
import {
  useConflicts,
  useCreateStandingOrder,
  useResolveConflict,
  useStandingOrders,
  useUpdateStandingOrder,
} from '@/lib/queries/standing-orders';

const WEEKDAY_SHORT = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];

function StandingOrdersContent() {
  const meta = useMeta();
  const orders = useStandingOrders();
  const availability = useAvailability(meta.data?.now.date ?? '', Boolean(meta.data));
  const conflicts = useConflicts(false);
  const create = useCreateStandingOrder();
  const update = useUpdateStandingOrder();
  const resolveConflict = useResolveConflict();

  const [formTarget, setFormTarget] = useState<StandingOrderDto | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!meta.data) {
    return null;
  }

  const showError = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : 'Uložení se nepodařilo.');

  const submit = (input: StandingOrderInput) => {
    setError(null);
    setNotice(null);
    const onSuccess = () => {
      setFormTarget(null);
      setNotice('Stálá objednávka uložena.');
    };
    if (formTarget === 'new') {
      create.mutate(input, { onSuccess, onError: showError });
    } else if (formTarget) {
      update.mutate({ id: formTarget.id, input }, { onSuccess, onError: showError });
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stálé objednávky"
        actions={
          <Button
            onClick={() => {
              setFormTarget('new');
              setError(null);
            }}
          >
            Nová stálá objednávka
          </Button>
        }
      />

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}
      {orders.isError ? <Alert tone="bad">Stálé objednávky se nepodařilo načíst.</Alert> : null}
      {availability.isError ? <Alert tone="bad">Výrobky se nepodařilo načíst.</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Zákazník</TH>
              <TH>Okno</TH>
              <TH>Dny</TH>
              <TH>Platnost</TH>
              <TH>Položky</TH>
              <TH>Aktivní</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {(orders.data ?? []).map((order) => (
              <TR key={order.id}>
                <TD>{order.customer.name}</TD>
                <TD>{slotLabel(order.slot.startMinute, order.slot.endMinute)}</TD>
                <TD>{order.weekdays.map((weekday) => WEEKDAY_SHORT[weekday - 1]).join(', ')}</TD>
                <TD>
                  {formatDateCs(order.validFrom)} –{' '}
                  {order.validTo ? formatDateCs(order.validTo) : 'bez omezení'}
                </TD>
                <TD>
                  {order.lines.map((line) => `${line.quantity}× ${line.productName}`).join(', ')}
                </TD>
                <TD>
                  <Badge tone={order.isActive ? 'ok' : 'neutral'}>
                    {order.isActive ? 'Ano' : 'Ne'}
                  </Badge>
                </TD>
                <TD>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setFormTarget(order);
                      setError(null);
                    }}
                  >
                    Upravit
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        {orders.data && orders.data.length === 0 ? (
          <p className="p-4 text-base text-neutral-600">Žádné stálé objednávky.</p>
        ) : null}
      </div>

      <ConflictsPanel
        conflicts={conflicts.data ?? []}
        resolving={resolveConflict.isPending}
        onResolve={(id) => {
          setError(null);
          resolveConflict.mutate(id, { onError: showError });
        }}
      />

      <StandingOrderForm
        open={formTarget !== null}
        order={formTarget !== null && formTarget !== 'new' ? formTarget : null}
        slots={meta.data.slots}
        products={(availability.data?.products ?? []).map((product) => ({
          id: product.productId,
          name: product.name,
        }))}
        today={meta.data.now.date}
        saving={create.isPending || update.isPending}
        error={error}
        onClose={() => setFormTarget(null)}
        onSubmit={submit}
      />
    </div>
  );
}

export default function StandingOrdersPage() {
  return (
    <RequireRole roles={['OWNER', 'STAFF']}>
      <StandingOrdersContent />
    </RequireRole>
  );
}
