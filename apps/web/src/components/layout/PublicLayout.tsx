'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui';
import { useBasket } from '@/lib/basket';
import { useLogout, useMe } from '@/lib/queries/auth';
import { useMeta } from '@/lib/queries/meta';
import { DemoBanner } from './DemoBanner';

export function PublicLayout({ children }: { children: ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const meta = useMeta();
  const me = useMe();
  const logout = useLogout();
  const basket = useBasket(slug);
  const router = useRouter();

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => router.push(`/${slug}`),
    });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-brand-100 bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2">
          <Link href={`/${slug}`} className="text-xl font-semibold text-brand-700">
            {meta.data?.tenant.name ?? 'Pekárna'}
          </Link>
          <nav className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${slug}`}
              className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
            >
              Nabídka
            </Link>
            <Link
              href={`/${slug}/pravidla`}
              className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
            >
              Pravidla
            </Link>
            <Link
              href={`/${slug}/kosik`}
              className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
            >
              Košík ({basket.count})
            </Link>
            {me.data?.role === 'CUSTOMER' ? (
              <Link
                href={`/${slug}/moje-rezervace`}
                className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
              >
                Moje rezervace
              </Link>
            ) : null}
            {me.data ? (
              <>
                <span className="px-2 text-base text-neutral-700">{me.data.displayName}</span>
                <Button variant="ghost" onClick={handleLogout} loading={logout.isPending}>
                  Odhlásit
                </Button>
              </>
            ) : (
              <>
                <Link
                  href={`/${slug}/prihlaseni`}
                  className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
                >
                  Přihlásit
                </Link>
                <Link
                  href={`/${slug}/registrace`}
                  className="flex min-h-11 items-center rounded-md border border-brand-500 px-3 text-base font-medium text-brand-700 hover:bg-brand-50"
                >
                  Registrace
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <DemoBanner />
        {children}
      </main>
      <footer className="border-t border-brand-100 bg-white px-4 py-4 text-sm text-neutral-600">
        <div className="mx-auto max-w-6xl">
          {meta.data?.tenant.address} · {meta.data?.tenant.contactPhone}
        </div>
      </footer>
    </div>
  );
}
