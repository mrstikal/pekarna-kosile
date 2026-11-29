'use client';

import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Alert, Button, Spinner } from '@/components/ui';
import { useMe } from '@/lib/queries/auth';
import type { Role } from '../layout/nav';

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const me = useMe();

  useEffect(() => {
    if (me.data === null) {
      router.replace(`/${slug}/prihlaseni?next=${encodeURIComponent(pathname)}`);
    }
  }, [me.data, pathname, router, slug]);

  if (me.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (me.isError) {
    return (
      <div className="space-y-3 p-8">
        <Alert tone="bad">Načtení účtu se nepovedlo.</Alert>
        <Button variant="secondary" onClick={() => me.refetch()}>
          Zkusit znovu
        </Button>
      </div>
    );
  }
  if (!me.data) {
    return null;
  }
  if (!roles.includes(me.data.role as Role)) {
    return (
      <div className="p-8">
        <Alert tone="bad">K této stránce nemáte přístup.</Alert>
      </div>
    );
  }
  return <>{children}</>;
}
