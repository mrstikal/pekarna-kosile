'use client';

import type { PublicProductDto } from '@bakery/contracts';
import { formatQuantity } from '@bakery/domain';
import { Alert, Card, EmptyState, MoneyText, PageHeader, Spinner } from '@/components/ui';
import { usePublicCatalog } from '@/lib/queries/catalog';

const CATEGORY_LABELS: Record<PublicProductDto['category'], string> = {
  BREAD: 'Chléb a bagety',
  ROLLS: 'Běžné pečivo',
  SWEET: 'Sladké pečivo',
  SEASONAL: 'Sezónní',
};

const CATEGORY_ORDER: PublicProductDto['category'][] = ['BREAD', 'ROLLS', 'SWEET', 'SEASONAL'];

export default function CatalogPage() {
  const catalog = usePublicCatalog();

  if (catalog.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (catalog.isError) {
    return <Alert tone="bad">Nabídku se nepodařilo načíst.</Alert>;
  }

  const products = catalog.data ?? [];
  if (products.length === 0) {
    return <EmptyState title="Nabídka je prázdná" />;
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Nabídka" description="Aktuální nabídka pekárny." />
      {CATEGORY_ORDER.map((category) => {
        const items = products.filter((product) => product.category === category);
        if (items.length === 0) {
          return null;
        }
        return (
          <section key={category}>
            <h2 className="mb-3 text-xl font-semibold text-brand-700">{CATEGORY_LABELS[category]}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((product) => (
                <Card key={product.id}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg font-semibold text-neutral-900">{product.name}</h3>
                    <MoneyText halers={product.priceHalers} />
                  </div>
                  <p className="text-sm text-neutral-500">{formatQuantity(product.weightG, 'g')}</p>
                  <p className="mt-2 text-base text-neutral-700">{product.description}</p>
                  <p className="mt-2 text-sm text-neutral-500">
                    Alergeny: {product.allergens.length > 0 ? product.allergens.join(', ') : '—'}
                  </p>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
