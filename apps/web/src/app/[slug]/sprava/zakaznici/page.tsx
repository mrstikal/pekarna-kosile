'use client';

import { formatDateCs, formatPhone } from '@bakery/domain';
import { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  Field,
  Input,
  PageHeader,
  Table,
  Tabs,
  TBody,
  TD,
  TH,
  THead,
  Textarea,
  TR,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import {
  useCustomerDetail,
  useCustomers,
  useDecideLinkRequest,
  useLinkRequests,
  useUpdateCustomer,
} from '@/lib/queries/customers';
import { StatusBadge } from '@/components/reservations/StatusBadge';

export default function CustomersPage() {
  const [tab, setTab] = useState('customers');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const customers = useCustomers(search);
  const detail = useCustomerDetail(selectedId);
  const update = useUpdateCustomer(selectedId ?? '');
  const requests = useLinkRequests();
  const decide = useDecideLinkRequest();

  useEffect(() => {
    if (!detail.data) {
      return;
    }
    setName(detail.data.name);
    setEmail(detail.data.email ?? '');
    setNote(detail.data.note);
    setError(null);
  }, [detail.data]);

  const save = () => {
    if (!selectedId) {
      return;
    }
    setError(null);
    update.mutate(
      { name, email: email || '', note },
      {
        onSuccess: () => detail.refetch(),
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Uložení se nepovedlo.'),
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Zákazníci" />
      <Tabs
        tabs={[
          { id: 'customers', label: 'Zákazníci' },
          { id: 'requests', label: 'Žádosti o spárování' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'customers' ? (
        <>
          <Input
            type="search"
            placeholder="Hledat jméno nebo telefon"
            aria-label="Hledat zákazníka"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Table>
            <THead>
              <TR>
                <TH>Jméno</TH>
                <TH>Telefon</TH>
                <TH>E-mail</TH>
                <TH>Účet</TH>
                <TH>Nevyzvednuto</TH>
              </TR>
            </THead>
            <TBody>
              {(customers.data ?? []).map((customer) => (
                <TR
                  key={customer.id}
                  className="cursor-pointer hover:bg-brand-50"
                  onClick={() => setSelectedId(customer.id)}
                >
                  <TD>{customer.name}</TD>
                  <TD>{formatPhone(customer.phone)}</TD>
                  <TD>{customer.email ?? '—'}</TD>
                  <TD>{customer.isLinked ? 'Ano' : 'Ne'}</TD>
                  <TD>{customer.noShowCount}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </>
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Uživatel</TH>
              <TH>Zákazník</TH>
              <TH>Telefon</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {(requests.data ?? []).map((request) => (
              <TR key={request.id}>
                <TD>
                  {request.user.displayName}
                  <br />
                  <span className="text-sm text-neutral-500">{request.user.email}</span>
                </TD>
                <TD>{request.customer.name}</TD>
                <TD>{formatPhone(request.customer.phone)}</TD>
                <TD>
                  <div className="flex gap-2">
                    <Button
                      loading={decide.isPending}
                      onClick={() => decide.mutate({ id: request.id, action: 'approve' })}
                    >
                      Spárovat
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => decide.mutate({ id: request.id, action: 'reject' })}
                    >
                      Zamítnout
                    </Button>
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <Dialog
        open={selectedId !== null}
        onClose={() => setSelectedId(null)}
        title={detail.data ? detail.data.name : 'Zákazník'}
      >
        {!detail.data ? null : (
          <div className="space-y-3">
            <Field label="Jméno a příjmení" htmlFor="customer-detail-name">
              <Input id="customer-detail-name" value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="E-mail" htmlFor="customer-detail-email">
              <Input
                id="customer-detail-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field label="Poznámka" htmlFor="customer-detail-note">
              <Textarea id="customer-detail-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </Field>
            {error ? <Alert tone="bad">{error}</Alert> : null}
            <Button loading={update.isPending} onClick={save}>
              Uložit
            </Button>
            <div>
              <h3 className="mb-1 text-base font-semibold">Poslední rezervace</h3>
              <ul className="space-y-1 text-sm text-neutral-600">
                {detail.data.recentReservations.map((reservation) => (
                  <li key={reservation.id}>
                    #{reservation.number} · {formatDateCs(reservation.date)} ·{' '}
                    <StatusBadge status={reservation.status} />
                  </li>
                ))}
                {detail.data.recentReservations.length === 0 ? <li>Žádné rezervace.</li> : null}
              </ul>
            </div>
            {detail.data.noShowCount > 0 ? (
              <Badge tone="warn">Nevyzvednuto: {detail.data.noShowCount}</Badge>
            ) : null}
          </div>
        )}
      </Dialog>
    </div>
  );
}
