'use client';

import type { CustomerDto } from '@bakery/contracts';
import { formatPhone } from '@bakery/domain';
import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Field, Input } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useCreateCustomer, useCustomerSearch } from '@/lib/queries/customers';

export function CustomerPicker({
  value,
  onSelect,
}: {
  value: CustomerDto | null;
  onSelect: (customer: CustomerDto | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const results = useCustomerSearch(debounced);
  const createCustomer = useCreateCustomer();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const openCreate = () => {
    const digits = search.replace(/\D/g, '');
    setPhone(digits.length >= 9 ? digits : '');
    setName(search.trim());
    setEmail('');
    setError(null);
    setCreating(true);
  };

  const saveCustomer = () => {
    setError(null);
    createCustomer.mutate(
      { name, phone, email: email || undefined, kind: 'PERSON' },
      {
        onSuccess: (customer) => {
          setCreating(false);
          setSearch(customer.name);
          onSelect(customer);
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Zákazníka se nepodařilo uložit.'),
      },
    );
  };

  if (value) {
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{value.name}</p>
            <p className="text-base text-neutral-600">{formatPhone(value.phone)}</p>
            {value.noShowCount > 0 ? <Badge tone="warn">Nevyzvednuto: {value.noShowCount}</Badge> : null}
          </div>
          <Button variant="secondary" onClick={() => onSelect(null)}>
            Změnit zákazníka
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <Field label="Telefon nebo jméno" htmlFor="customer-search">
        <Input
          id="customer-search"
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results.data && results.data.length > 0) {
              event.preventDefault();
              onSelect(results.data[0]);
            }
          }}
        />
      </Field>
      {results.data && results.data.length > 0 ? (
        <div className="space-y-2">
          {results.data.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => onSelect(customer)}
              className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 rounded-md border border-brand-100 bg-white px-3 py-2 text-left hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span className="text-base font-medium">{customer.name}</span>
              <span className="text-sm text-neutral-600">{formatPhone(customer.phone)}</span>
              {customer.noShowCount > 0 ? <Badge tone="warn">Nevyzvednuto: {customer.noShowCount}</Badge> : null}
            </button>
          ))}
        </div>
      ) : null}
      {!creating ? (
        <Button variant="secondary" onClick={openCreate}>
          Nový zákazník
        </Button>
      ) : (
        <Card className="space-y-3">
          <Field label="Jméno a příjmení" htmlFor="new-customer-name">
            <Input id="new-customer-name" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Telefon" htmlFor="new-customer-phone">
            <Input id="new-customer-phone" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label="E-mail (nepovinné)" htmlFor="new-customer-email">
            <Input id="new-customer-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          {error ? <Alert tone="bad">{error}</Alert> : null}
          <div className="flex gap-2">
            <Button loading={createCustomer.isPending} onClick={saveCustomer}>
              Uložit zákazníka
            </Button>
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Zrušit
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
