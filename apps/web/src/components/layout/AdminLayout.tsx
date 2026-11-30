'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui';
import { useLogout, useMe } from '@/lib/queries/auth';
import { DemoBanner } from './DemoBanner';
import { ADMIN_NAV, ROLE_LABELS_CS } from './nav';
import type { Role } from './nav';

export function AdminLayout({ children }: { children: ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const me = useMe();
  const logout = useLogout();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const role = (me.data?.role ?? 'CUSTOMER') as Role;
  const items = ADMIN_NAV.filter((item) => item.roles.includes(role));

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => router.push(`/${slug}`),
    });
  };

  const nav = (
    <nav className="flex flex-col gap-1">
      {items.map((item) => (
        <Link
          key={item.href}
          href={`/${slug}/${item.href}`}
          onClick={() => setMenuOpen(false)}
          className="flex min-h-11 items-center rounded-md px-3 text-base text-brand-700 hover:bg-brand-50"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-brand-100 bg-white p-4 lg:flex">
        <div className="mb-4">
          <p className="text-lg font-semibold text-brand-700">Správa pekárny</p>
          <p className="text-sm text-neutral-600">
            {me.data?.displayName} · {ROLE_LABELS_CS[role]}
          </p>
        </div>
        {nav}
        <div className="mt-auto pt-4">
          <Button variant="ghost" onClick={handleLogout} loading={logout.isPending} className="w-full">
            Odhlásit
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-brand-100 bg-white px-4 py-2 lg:hidden">
          <div className="min-w-0">
            <p className="text-base font-semibold text-brand-700">Správa pekárny</p>
            <p className="truncate text-sm text-neutral-600">
              {me.data?.displayName} · {ROLE_LABELS_CS[role]}
            </p>
          </div>
          <Button variant="secondary" onClick={() => setMenuOpen((open) => !open)}>
            Menu
          </Button>
        </header>
        {menuOpen ? (
          <div className="border-b border-brand-100 bg-white p-4 lg:hidden">
            {nav}
            <div className="mt-2">
              <Button variant="ghost" onClick={handleLogout} loading={logout.isPending} className="w-full">
                Odhlásit
              </Button>
            </div>
          </div>
        ) : null}
        <main className="flex-1 p-4">
          <DemoBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
