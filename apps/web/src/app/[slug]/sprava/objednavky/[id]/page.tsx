'use client';

import { addDays, formatDateCs, formatDateShortCs, formatMinute, formatQuantity } from '@bakery/domain';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Dialog,
  Input,
  MoneyText,
  PageHeader,
  QuantityStepper,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES } from '@/lib/labels';
import { useMe } from '@/lib/queries/auth';
import { useMeta } from '@/lib/queries/meta';
import {
  usePurchaseOrder,
  useReceiveOrder,
  useSendOrder,
  useUpdateOrderLines,
} from '@/lib/queries/orders';

export default function PurchaseOrderDetailPage() {
  const { slug, id } = useParams<{ slug: string; id: string }>();
  const me = useMe();
  const meta = useMeta();
  const order = usePurchaseOrder(id);
  const updateLines = useUpdateOrderLines(id);
  const sendOrder = useSendOrder(id);
  const receiveOrder = useReceiveOrder(id);

  const [packs, setPacks] = useState<Record<string, number>>({});
  const [received, setReceived] = useState<Record<string, string>>({});
  const [receiving, setReceiving] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seededKey = useRef<string | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    if (!order.data) {
      return;
    }
    const key = `${order.data.id}:${order.data.status}`;
    if (seededKey.current === key && dirty.current) {
      return;
    }
    setPacks(Object.fromEntries(order.data.lines.map((line) => [line.id, line.packs])));
    setReceived(
      Object.fromEntries(order.data.lines.map((line) => [line.id, String(line.quantity)])),
    );
    setReceiving(false);
    seededKey.current = key;
    dirty.current = false;
  }, [order.data]);

  if (order.isError) {
    return (
      <div className="space-y-3">
        <PageHeader title="Objednávka" />
        <Alert tone="bad">Objednávku se nepodařilo načíst.</Alert>
      </div>
    );
  }

  if (!order.data || !me.data || !meta.data) {
    return null;
  }

  const data = order.data;
  const role = me.data.role;
  const isDraft = data.status === 'DRAFT';
  const isSent = data.status === 'SENT';
  const canEdit = role === 'OWNER' && isDraft;
  const canReceive = (role === 'OWNER' || role === 'BAKER') && isSent;

  const showError = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : 'Operaci se nepodařilo uložit.');

  const saveLines = () => {
    setError(null);
    setNotice(null);
    updateLines.mutate(
      { lines: data.lines.map((line) => ({ lineId: line.id, packs: packs[line.id] ?? line.packs })) },
      {
        onSuccess: () => {
          dirty.current = false;
          setNotice('Změny uloženy.');
        },
        onError: showError,
      },
    );
  };

  const confirmReceive = () => {
    setError(null);
    setNotice(null);
    receiveOrder.mutate(
      {
        lines: data.lines.map((line) => ({
          lineId: line.id,
          receivedQty: Number(received[line.id] ?? line.quantity),
        })),
      },
      {
        onSuccess: () => {
          setReceiving(false);
          setNotice('Příjem závozu potvrzen.');
        },
        onError: showError,
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Objednávka na závoz ${formatDateCs(data.deliveryDate)} ve 3:00`}
        actions={
          <div className="flex flex-wrap gap-2">
            {role === 'OWNER' ? (
              <a
                href={`/api/t/${slug}/purchase-orders/${data.id}/csv`}
                className="flex min-h-11 items-center rounded-md border border-brand-500 bg-white px-4 text-base text-brand-700 hover:bg-brand-50"
              >
                CSV
              </a>
            ) : null}
            <Link
              href={`/${slug}/sprava/objednavky/${data.id}/tisk`}
              className="flex min-h-11 items-center rounded-md border border-brand-500 bg-white px-4 text-base text-brand-700 hover:bg-brand-50"
            >
              Tisk
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={ORDER_STATUS_TONES[data.status] ?? 'neutral'}>
          {ORDER_STATUS_LABELS[data.status] ?? data.status}
        </Badge>
        {isDraft ? (
          <p className="text-base text-neutral-700">
            Odeslat do {formatDateShortCs(addDays(data.deliveryDate, -1))}{' '}
            {formatMinute(meta.data.settings.orderDeadlineMinute)}
          </p>
        ) : null}
        <p className="text-sm text-neutral-600">Dodavatel: {data.supplierName}</p>
      </div>

      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {error ? <Alert tone="bad">{error}</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Surovina</TH>
              <TH className="text-right">Potřeba</TH>
              <TH className="text-right">Očekávaný stav</TH>
              <TH className="text-right">Pojistná zásoba</TH>
              <TH className="text-right">Balení</TH>
              <TH>Počet balení</TH>
              <TH className="text-right">Množství</TH>
              <TH className="text-right">Cena</TH>
            </TR>
          </THead>
          <TBody>
            {data.lines.map((line) => (
              <TR key={line.id}>
                <TD>
                  {line.name}
                  <span className="block text-sm text-neutral-500">{line.explanation}</span>
                </TD>
                <TD className="text-right tabular-nums">{formatQuantity(line.needQty, line.unit)}</TD>
                <TD className="text-right tabular-nums">
                  {formatQuantity(line.projectedStock, line.unit)}
                </TD>
                <TD className="text-right tabular-nums">
                  {formatQuantity(line.safetyStock, line.unit)}
                </TD>
                <TD className="text-right tabular-nums">
                  {formatQuantity(line.packSize, line.unit)}
                </TD>
                <TD>
                  {canEdit ? (
                    <QuantityStepper
                      value={packs[line.id] ?? line.packs}
                      min={0}
                      max={999}
                      ariaLabel={`${line.name} – počet balení`}
                      onChange={(value) => {
                        dirty.current = true;
                        setPacks((current) => ({ ...current, [line.id]: value }));
                      }}
                    />
                  ) : receiving ? (
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      aria-label={`${line.name} – Přijato`}
                      value={received[line.id] ?? String(line.quantity)}
                      onChange={(event) => {
                        dirty.current = true;
                        setReceived((current) => ({ ...current, [line.id]: event.target.value }));
                      }}
                      className="w-28"
                    />
                  ) : (
                    <span className="tabular-nums">{line.packs}</span>
                  )}
                </TD>
                <TD className="text-right tabular-nums">
                  {formatQuantity(line.quantity, line.unit)}
                </TD>
                <TD className="text-right">
                  <MoneyText halers={line.lineTotalHalers} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <p className="text-right text-lg font-semibold" data-testid="order-total">
        Celkem: <MoneyText halers={data.totalHalers} />
      </p>

      <div className="flex flex-wrap gap-2">
        {canEdit ? (
          <>
            <Button onClick={saveLines} loading={updateLines.isPending}>
              Uložit změny
            </Button>
            <Button variant="secondary" onClick={() => setSendOpen(true)}>
              Odeslat dodavateli
            </Button>
          </>
        ) : null}
        {canReceive && !receiving ? (
          <Button
            onClick={() => {
              dirty.current = true;
              setReceiving(true);
            }}
          >
            Příjem závozu
          </Button>
        ) : null}
        {canReceive && receiving ? (
          <>
            <Button onClick={confirmReceive} loading={receiveOrder.isPending}>
              Potvrdit příjem
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                dirty.current = false;
                setReceiving(false);
              }}
            >
              Zpět
            </Button>
          </>
        ) : null}
      </div>

      <Dialog open={sendOpen} onClose={() => setSendOpen(false)} title="Odeslat dodavateli">
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-brand-50 p-3 text-base">
          {data.emailText}
        </pre>
        <div className="mt-4 flex gap-2">
          <Button
            loading={sendOrder.isPending}
            onClick={() => {
              setError(null);
              setNotice(null);
              sendOrder.mutate(undefined, {
                onSuccess: () => {
                  setSendOpen(false);
                  setNotice('Objednávka odeslána.');
                },
                onError: (err) => {
                  setSendOpen(false);
                  showError(err);
                },
              });
            }}
          >
            Odeslat
          </Button>
          <Button variant="ghost" onClick={() => setSendOpen(false)}>
            Zpět
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
