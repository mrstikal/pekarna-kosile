'use client';

import { formatDateCs, formatQuantity } from '@bakery/domain';
import { useParams } from 'next/navigation';
import { Alert, Button } from '@/components/ui';
import { ORDER_STATUS_LABELS } from '@/lib/labels';
import { usePurchaseOrder } from '@/lib/queries/orders';

export default function PurchaseOrderPrintPage() {
  const { id } = useParams<{ id: string }>();
  const order = usePurchaseOrder(id);

  if (order.isError) {
    return (
      <div className="p-4">
        <Alert tone="bad">Objednávku se nepodařilo načíst.</Alert>
      </div>
    );
  }

  if (!order.data) {
    return null;
  }

  const data = order.data;

  return (
    <div className="space-y-6 bg-white p-4 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-semibold">
          Objednávka na závoz {formatDateCs(data.deliveryDate)} ve 3:00
        </h1>
        <Button onClick={() => window.print()}>Tisk</Button>
      </div>
      <h1 className="hidden text-2xl font-semibold print:block">
        Objednávka na závoz {formatDateCs(data.deliveryDate)} ve 3:00
      </h1>

      <p className="text-base">
        Dodavatel: {data.supplierName} · Stav: {ORDER_STATUS_LABELS[data.status] ?? data.status}
      </p>

      <table className="w-full border-collapse text-left text-base">
        <thead>
          <tr className="border-b border-neutral-400">
            <th className="py-1">Surovina</th>
            <th className="py-1 text-right">Balení</th>
            <th className="py-1 text-right">Počet balení</th>
            <th className="py-1 text-right">Množství</th>
          </tr>
        </thead>
        <tbody>
          {data.lines.map((line) => (
            <tr key={line.id} className="border-b border-neutral-200">
              <td className="py-1">{line.name}</td>
              <td className="py-1 text-right">{formatQuantity(line.packSize, line.unit)}</td>
              <td className="py-1 text-right">{line.packs}</td>
              <td className="py-1 text-right">{formatQuantity(line.quantity, line.unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="text-right text-lg font-semibold">
        Celkem: {(data.totalHalers / 100).toFixed(2).replace('.', ',')} Kč
      </p>
    </div>
  );
}
