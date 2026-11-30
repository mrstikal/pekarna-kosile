'use client';

import type { DashboardPricingDto } from '@bakery/contracts';
import { formatCzk } from '@bakery/domain';
import Link from 'next/link';
import { Card } from '@/components/ui';

export function PricingCard({ pricing, slug }: { pricing: DashboardPricingDto; slug: string }) {
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-brand-700">Ceny pod cílovou marží</h2>
        <Link href={`/${slug}/sprava/naklady`} className="text-base text-brand-700 underline">
          Náklady a ceny
        </Link>
      </div>
      <p className="text-base text-neutral-800">Pod cílem: {pricing.belowTargetCount}</p>
      {pricing.top.length > 0 ? (
        <ul className="space-y-1 text-base">
          {pricing.top.map((row) => (
            <li key={row.productId} className="flex flex-wrap justify-between gap-2">
              <span>{row.name}</span>
              <span className="tabular-nums text-neutral-700">
                {(row.marginPermille / 10).toFixed(1)} % → {formatCzk(row.recommendedPriceHalers)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
