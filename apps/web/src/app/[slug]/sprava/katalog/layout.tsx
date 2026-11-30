'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';

const TABS = [
  { href: 'suroviny', label: 'Suroviny' },
  { href: 'polotovary', label: 'Polotovary' },
  { href: 'vyrobky', label: 'Výrobky' },
];

function CatalogTabs() {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  return (
    <div role="tablist" className="flex flex-wrap gap-2 border-b border-brand-100 pb-2">
      {TABS.map((tab) => {
        const href = `/${slug}/sprava/katalog/${tab.href}`;
        const active = pathname.startsWith(href);
        return (
          <Link
            key={tab.href}
            href={href}
            role="tab"
            aria-selected={active}
            className={`inline-flex min-h-11 items-center rounded-md px-3 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              active ? 'bg-brand-600 text-white' : 'text-brand-700 hover:bg-brand-100'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole roles={['OWNER']}>
      <div className="space-y-4">
        <CatalogTabs />
        {children}
      </div>
    </RequireRole>
  );
}
