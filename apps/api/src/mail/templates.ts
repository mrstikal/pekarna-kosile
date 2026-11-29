import { formatCzk, formatDateShortCs, formatMinute, formatQuantity } from '@bakery/domain';

export interface ReservationTemplateData {
  number: number;
  date: string;
  slot: { startMinute: number; endMinute: number };
  lines: { quantity: number; productName: string; unitPriceHalers: number }[];
  totalHalers: number;
  bakeryName: string;
  contactPhone: string;
}

export interface LinkApprovedData {
  customerName: string;
  bakeryName: string;
  contactPhone: string;
}

export interface OrderTemplateData {
  deliveryDate: string;
  lines: { name: string; packs: number; packSize: number; unit: 'g' | 'ml' | 'pcs' }[];
}

export function reservationConfirmed(data: ReservationTemplateData): { subject: string; body: string } {
  const lines = data.lines
    .map((line) => `${line.quantity} × ${line.productName} – ${formatCzk(line.unitPriceHalers * line.quantity)}`)
    .join('\n');
  return {
    subject: `Potvrzení rezervace č. ${data.number} na ${formatDateShortCs(data.date)}`,
    body: [
      'Dobrý den,',
      '',
      `vaše rezervace č. ${data.number} na ${formatDateShortCs(data.date)} je potvrzená.`,
      '',
      lines,
      '',
      `Celkem: ${formatCzk(data.totalHalers)}`,
      `Výdej: ${formatMinute(data.slot.startMinute)}–${formatMinute(data.slot.endMinute)}`,
      '',
      'Platí se při výdeji.',
      'Rezervaci můžete zrušit online, dokud je plán výrobků otevřený.',
      '',
      data.bakeryName,
      data.contactPhone,
    ].join('\n'),
  };
}

export function reservationChanged(data: ReservationTemplateData): { subject: string; body: string } {
  const confirmed = reservationConfirmed(data);
  return {
    subject: `Změna rezervace č. ${data.number} na ${formatDateShortCs(data.date)}`,
    body: confirmed.body,
  };
}

export function reservationCancelled(data: ReservationTemplateData): { subject: string; body: string } {
  return {
    subject: `Zrušení rezervace č. ${data.number} na ${formatDateShortCs(data.date)}`,
    body: [
      'Dobrý den,',
      '',
      `vaše rezervace č. ${data.number} na ${formatDateShortCs(data.date)} byla zrušena.`,
      '',
      data.bakeryName,
      data.contactPhone,
    ].join('\n'),
  };
}

export function linkApproved(data: LinkApprovedData): { subject: string; body: string } {
  return {
    subject: 'Propojení účtu se zákazníkem bylo schváleno',
    body: [
      'Dobrý den,',
      '',
      `váš účet byl propojen se zákazníkem ${data.customerName}.`,
      'Nyní můžete rezervovat online.',
      '',
      data.bakeryName,
      data.contactPhone,
    ].join('\n'),
  };
}

export function orderToSupplier(data: OrderTemplateData): { subject: string; body: string } {
  const lines = data.lines
    .map(
      (line) =>
        `${line.name}: ${line.packs} × ${formatQuantity(line.packSize, line.unit)}`,
    )
    .join('\n');
  return {
    subject: `Objednávka surovin – závoz ${data.deliveryDate} – Pekárna Košile`,
    body: ['Dobrý den,', '', `objednáváme suroviny na závoz ${data.deliveryDate}:`, '', lines, '', 'Děkujeme.'].join(
      '\n',
    ),
  };
}

export function orderReminder(data: { deliveryDate: string }): { subject: string; body: string } {
  return {
    subject: `Připomínka: objednávka surovin na ${data.deliveryDate} ještě nebyla odeslána`,
    body: [
      'Dobrý den,',
      '',
      `objednávka surovin na závoz ${data.deliveryDate} ještě nebyla odeslána.`,
      'Otevřete prosím objednávky a odešlete ji dodavateli.',
    ].join('\n'),
  };
}
