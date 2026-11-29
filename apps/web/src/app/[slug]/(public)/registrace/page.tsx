'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert, Button, Card, Checkbox, Field, Input, PageHeader } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useRegister } from '@/lib/queries/auth';

export default function RegisterPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const register = useRegister();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    register.mutate(
      { name, email, phone, password, consent: true },
      {
        onSuccess: (me) => {
          if (me.pendingLink) {
            setPending(true);
            return;
          }
          router.push(`/${slug}`);
        },
        onError: (err) => {
          setError(err instanceof ApiError ? err.message : 'Registrace se nepodařila.');
        },
      },
    );
  };

  if (pending) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <PageHeader title="Registrace" />
        <Alert tone="info">Váš účet čeká na potvrzení v prodejně. Ozveme se vám.</Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageHeader title="Registrace" />
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Jméno a příjmení" htmlFor="name">
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="E-mail" htmlFor="email">
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Telefon" htmlFor="phone">
            <Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </Field>
          <Field label="Heslo" htmlFor="password" hint="Alespoň 8 znaků.">
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>
          <label className="flex items-start gap-3 text-base">
            <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            <span>Souhlasím se zpracováním osobních údajů</span>
          </label>
          {error ? <Alert tone="bad">{error}</Alert> : null}
          <Button type="submit" loading={register.isPending} disabled={!consent} className="w-full">
            Zaregistrovat se
          </Button>
        </form>
      </Card>
    </div>
  );
}
