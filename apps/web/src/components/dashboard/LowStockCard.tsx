'use client';

import type { DashboardLowStockDto } from '@bakery/contracts';
import Link from 'next/link';
import { Card } from '@/components/ui';

export function LowStockCard({ items, slug }: { items: DashboardLowStockDto[]; slug: string }) {
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-brand-700">Sklad pod pojistnou zásobou</h2>
        <Link href={`/${slug}/sprava/sklad`} className="text-base text-brand-700 underline">
          Sklad
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="text-base text-neutral-600">Vše je nad pojistnou zásobou.</p>
      ) : (
        <ul className="space-y-1 text-base">
          {items.map((item) => (
            <li key={item.ingredientId} className="flex flex-wrap justify-between gap-2">
              <span>{item.name}</span>
              <span className="tabular-nums text-neutral-700">
                {item.stock} / {item.safetyStock}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
