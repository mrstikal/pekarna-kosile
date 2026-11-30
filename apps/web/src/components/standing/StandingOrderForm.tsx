'use client';

import type { CustomerDto, StandingOrderDto, StandingOrderInput } from '@bakery/contracts';
import { useEffect, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  Dialog,
  Field,
  Input,
  Select,
  Textarea,
} from '@/components/ui';
import { CustomerPicker } from '@/components/reservations/CustomerPicker';
import { WEEKDAY_LABELS } from '@/components/operations/times';
import { slotLabel } from '@/lib/labels';

interface StandingOrderFormProps {
  open: boolean;
  order: StandingOrderDto | null;
  slots: { id: string; startMinute: number; endMinute: number }[];
  products: { id: string; name: string }[];
  today: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: StandingOrderInput) => void;
}

function customerFromOrder(order: StandingOrderDto | null): CustomerDto | null {
  if (!order) {
    return null;
  }
  return {
    id: order.customer.id,
    name: order.customer.name,
    phone: order.customer.phone,
    email: null,
    kind: 'PERSON',
    note: '',
    isLinked: false,
    noShowCount: 0,
    blockedOnline: false,
  };
}

export function StandingOrderForm({
  open,
  order,
  slots,
  products,
  today,
  saving,
  error,
  onClose,
  onSubmit,
}: StandingOrderFormProps) {
  const [customer, setCustomer] = useState<CustomerDto | null>(customerFromOrder(order));
  const [slotId, setSlotId] = useState('');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [validFrom, setValidFrom] = useState(today);
  const [validTo, setValidTo] = useState('');
  const [lines, setLines] = useState<{ productId: string; quantity: string }[]>([]);
  const [note, setNote] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const initializedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedKey.current = null;
      return;
    }
    const key = order?.id ?? 'new';
    if (initializedKey.current === key) {
      return;
    }
    initializedKey.current = key;
    setCustomer(customerFromOrder(order));
    setSlotId(order?.slot.id ?? '');
    setWeekdays(order?.weekdays ?? []);
    setValidFrom(order?.validFrom ?? today);
    setValidTo(order?.validTo ?? '');
    setLines(
      order
        ? order.lines.map((line) => ({ productId: line.productId, quantity: String(line.quantity) }))
        : [{ productId: '', quantity: '1' }],
    );
    setNote(order?.note ?? '');
    setIsActive(order?.isActive ?? true);
    setFormError(null);
  }, [open, order, today]);

  const submit = () => {
    setFormError(null);
    if (!customer) {
      setFormError('Vyberte zákazníka.');
      return;
    }
    if (slotId === '') {
      setFormError('Vyberte výdejní okno.');
      return;
    }
    if (weekdays.length === 0) {
      setFormError('Vyberte alespoň jeden den.');
      return;
    }
    const cleanLines = lines
      .filter((line) => line.productId !== '')
      .map((line) => ({ productId: line.productId, quantity: Number(line.quantity) || 1 }));
    if (cleanLines.length === 0) {
      setFormError('Přidejte alespoň jeden výrobek.');
      return;
    }
    onSubmit({
      customerId: customer.id,
      slotId,
      weekdays,
      validFrom,
      validTo: validTo === '' ? null : validTo,
      note: note.trim() === '' ? undefined : note.trim(),
      isActive,
      lines: cleanLines,
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={order ? `Upravit stálou objednávku – ${order.customer.name}` : 'Nová stálá objednávka'}
    >
      <div className="space-y-4">
        <CustomerPicker value={customer} onSelect={setCustomer} />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Výdejní okno" htmlFor="standing-slot">
            <Select
              id="standing-slot"
              value={slotId}
              onChange={(event) => setSlotId(event.target.value)}
            >
              <option value="">Vyberte okno</option>
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slotLabel(slot.startMinute, slot.endMinute)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="space-y-1">
            <p className="text-sm font-medium text-neutral-800">Dny v týdnu</p>
            <div className="flex flex-wrap gap-3">
              {[1, 2, 3, 4, 5, 6].map((weekday) => (
                <label key={weekday} className="flex min-h-11 items-center gap-2 text-base">
                  <Checkbox
                    checked={weekdays.includes(weekday)}
                    onChange={(event) =>
                      setWeekdays((current) =>
                        event.target.checked
                          ? [...current, weekday].sort((a, b) => a - b)
                          : current.filter((day) => day !== weekday),
                      )
                    }
                  />
                  {WEEKDAY_LABELS[weekday]}
                </label>
              ))}
            </div>
          </div>
          <Field label="Platí od" htmlFor="standing-valid-from">
            <Input
              id="standing-valid-from"
              type="date"
              value={validFrom}
              onChange={(event) => setValidFrom(event.target.value)}
            />
          </Field>
          <Field label="Platí do" htmlFor="standing-valid-to">
            <Input
              id="standing-valid-to"
              type="date"
              value={validTo}
              onChange={(event) => setValidTo(event.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-neutral-800">Položky</p>
          {lines.map((line, index) => (
            <div key={index} className="flex flex-wrap items-end gap-2">
              <Select
                aria-label="Výrobek"
                value={line.productId}
                onChange={(event) =>
                  setLines((current) =>
                    current.map((item, i) =>
                      i === index ? { ...item, productId: event.target.value } : item,
                    ),
                  )
                }
                className="w-72"
              >
                <option value="">Vyberte výrobek</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </Select>
              <input
                aria-label="Množství"
                type="number"
                min={1}
                max={2000}
                value={line.quantity}
                onChange={(event) =>
                  setLines((current) =>
                    current.map((item, i) =>
                      i === index ? { ...item, quantity: event.target.value } : item,
                    ),
                  )
                }
                className="min-h-11 w-24 rounded-md border border-neutral-300 bg-white px-2 text-base"
              />
              <Button
                variant="ghost"
                onClick={() => setLines((current) => current.filter((_item, i) => i !== index))}
              >
                Odebrat
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => setLines((current) => [...current, { productId: '', quantity: '1' }])}
          >
            Přidat řádek
          </Button>
        </div>

        <Field label="Poznámka" htmlFor="standing-note">
          <Textarea
            id="standing-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>

        <label className="flex min-h-11 items-center gap-2 text-base">
          <Checkbox checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          Aktivní
        </label>

        {formError ? <p className="text-sm text-bad-600">{formError}</p> : null}
        {error ? <p className="text-sm text-bad-600">{error}</p> : null}

        <div className="flex gap-2">
          <Button onClick={submit} loading={saving}>
            Uložit stálou objednávku
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Zpět
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
