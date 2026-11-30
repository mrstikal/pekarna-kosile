'use client';

import type { PricingDto, PricingRowDto } from '@bakery/contracts';
import { formatCzk } from '@bakery/domain';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  MoneyText,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';

interface PricingTabProps {
  pricing: PricingDto | undefined;
  applying: boolean;
  error: string | null;
  onApply: (productId: string, priceHalers: number) => void;
}

function percent(value: number): string {
  return `${(value / 10).toFixed(1)} %`;
}

export function PricingTab({ pricing, applying, error, onApply }: PricingTabProps) {
  const [target, setTarget] = useState<PricingRowDto | null>(null);

  if (!pricing) {
    return null;
  }

  return (
    <div className="space-y-4">
      {pricing.ratesAvailable && pricing.rates ? (
        <Card>
          <p className="text-base text-neutral-800">
            Sazby z měsíce {pricing.rateMonth}: práce{' '}
            {formatCzk(Math.round(pricing.rates.wageRate))}/min, provoz{' '}
            {formatCzk(Math.round(pricing.rates.operationalRate))}/min
          </p>
          <p className="text-sm text-neutral-600">
            Cílová marže {(pricing.targetMarginPermille / 10).toFixed(1)} %
          </p>
        </Card>
      ) : (
        <Card>
          <p className="text-base text-neutral-800">{pricing.message}</p>
        </Card>
      )}

      {error ? <p className="text-sm text-bad-600">{error}</p> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Výrobek</TH>
              <TH className="text-right">Cena</TH>
              <TH className="text-right">Materiál</TH>
              <TH className="text-right">Práce</TH>
              <TH className="text-right">Provoz</TH>
              <TH className="text-right">Neprodáno</TH>
              <TH className="text-right">Náklad/ks</TH>
              <TH>Marže</TH>
              <TH className="text-right">Doporučená cena</TH>
              <TH>Akce</TH>
            </TR>
          </THead>
          <TBody>
            {pricing.products.map((row) => (
              <TR key={row.productId}>
                <TD>{row.name}</TD>
                <TD className="text-right">
                  <MoneyText halers={row.priceHalers} />
                </TD>
                <TD className="text-right">
                  <MoneyText halers={Math.round(row.materialHalers)} />
                </TD>
                <TD className="text-right">
                  <MoneyText halers={Math.round(row.laborHalers)} />
                </TD>
                <TD className="text-right">
                  <MoneyText halers={Math.round(row.operationalHalers)} />
                </TD>
                <TD className="text-right tabular-nums">
                  {(row.unsoldRate * 100).toFixed(1)} %
                </TD>
                <TD className="text-right">
                  <MoneyText halers={row.costHalers} />
                </TD>
                <TD>
                  <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
                    {percent(row.marginPermille)}
                    {row.belowTarget ? <Badge tone="bad">Pod cílem</Badge> : null}
                  </span>
                </TD>
                <TD className="text-right">
                  <MoneyText halers={row.recommendedPriceHalers} />
                </TD>
                <TD>
                  <Button variant="secondary" onClick={() => setTarget(row)}>
                    Použít
                  </Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <Dialog
        open={target !== null}
        onClose={() => setTarget(null)}
        title="Změnit cenu"
      >
        <p className="text-base">
          Změnit cenu z {target ? formatCzk(target.priceHalers) : ''} na{' '}
          {target ? formatCzk(target.recommendedPriceHalers) : ''}?
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            loading={applying}
            onClick={() => {
              if (target) {
                onApply(target.productId, target.recommendedPriceHalers);
              }
              setTarget(null);
            }}
          >
            Změnit cenu
          </Button>
          <Button variant="ghost" onClick={() => setTarget(null)}>
            Zpět
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
