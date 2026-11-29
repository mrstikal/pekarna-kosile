'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Alert, Button, Card, Field, Input, PageHeader, Spinner } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useLogin } from '@/lib/queries/auth';

function LoginForm() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    login.mutate(
      { email, password },
      {
        onSuccess: (me) => {
          const rawNext = search.get('next');
          let safeNext: string | null = null;
          if (rawNext) {
            try {
              const resolved = new URL(rawNext, window.location.origin);
              if (
                resolved.origin === window.location.origin &&
                !resolved.pathname.startsWith('//')
              ) {
                safeNext = `${resolved.pathname}${resolved.search}${resolved.hash}`;
              }
            } catch {
              safeNext = null;
            }
          }
          const target =
            me.role === 'CUSTOMER' ? (safeNext ?? `/${slug}`) : `/${slug}/sprava`;
          router.push(target);
        },
        onError: (err) => {
          setError(err instanceof ApiError ? err.message : 'Přihlášení se nepodařilo.');
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageHeader title="Přihlášení" />
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Field label="E-mail" htmlFor="email">
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Heslo" htmlFor="password">
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>
          {error ? <Alert tone="bad">{error}</Alert> : null}
          <Button type="submit" loading={login.isPending} className="w-full">
            Přihlásit se
          </Button>
        </form>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
