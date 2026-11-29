import { INestApplication } from '@nestjs/common';
import { emailOutbox } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { MailService } from '../src/mail/mail.service';
import { orderToSupplier, reservationConfirmed } from '../src/mail/templates';
import { createTestApp } from './helpers/app';
import { closeTestDb, getTestDb } from './helpers/db';
import { createBareTenant } from './helpers/fixtures';

describe('mail', () => {
  const db = getTestDb();
  let app: INestApplication;
  let tenantId: string;
  let mail: MailService;

  beforeAll(async () => {
    app = await createTestApp();
    const tenant = await createBareTenant(db, {
      users: [{ email: 'owner@mail.example', role: 'OWNER', displayName: 'Majitel' }],
    });
    tenantId = tenant.tenant.id;
    mail = app.get(MailService);
  });

  afterAll(async () => {
    await app.close();
    await closeTestDb();
  });

  it('stores an outbox row with transport outbox and no delivered_at', async () => {
    mail.suppressed = false;
    await mail.send({
      tenantId,
      to: 'zakaznik@example.com',
      subject: 'Testovací zpráva',
      body: 'Tělo zprávy',
      kind: 'test',
    });
    const rows = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.subject, 'Testovací zpráva')));
    expect(rows).toHaveLength(1);
    expect(rows[0].transport).toBe('outbox');
    expect(rows[0].deliveredAt).toBeNull();
    expect(rows[0].toAddress).toBe('zakaznik@example.com');
    expect(rows[0].bodyText).toContain('Tělo zprávy');
    expect(rows[0].bodyText).toContain('Odeslaný e-mail');
  });

  it('stores nothing when suppressed', async () => {
    mail.suppressed = true;
    try {
      await mail.send({
        tenantId,
        to: 'zakaznik@example.com',
        subject: 'Potlačená zpráva',
        body: 'Tělo zprávy',
        kind: 'test',
      });
    } finally {
      mail.suppressed = false;
    }
    const rows = await db
      .select()
      .from(emailOutbox)
      .where(and(eq(emailOutbox.tenantId, tenantId), eq(emailOutbox.subject, 'Potlačená zpráva')));
    expect(rows).toHaveLength(0);
  });

  it('renders the reservation confirmation with number, items, total and payment note', () => {
    const template = reservationConfirmed({
      number: 42,
      date: '2026-12-03',
      slot: { startMinute: 540, endMinute: 660 },
      lines: [{ quantity: 2, productName: 'Chléb k ošatce', unitPriceHalers: 5900 }],
      totalHalers: 11800,
      bakeryName: 'Pekárna Košile',
      contactPhone: '+420 777 123 456',
    });
    expect(template.subject).toBe('Potvrzení rezervace č. 42 na čt 3. 12.');
    const body = template.body.replace(/\u00a0/g, ' ');
    expect(body).toContain('2 × Chléb k ošatce');
    expect(body).toContain('Celkem: 118,00 Kč');
    expect(body).toContain('Výdej: 9:00–11:00');
    expect(body).toContain('Platí se při výdeji.');
    expect(body).toContain('Pekárna Košile');
  });

  it('renders the supplier order with one line per item', () => {
    const template = orderToSupplier({
      deliveryDate: '2026-12-03',
      lines: [
        { name: 'Mouka pšeničná', packs: 2, packSize: 25000, unit: 'g' },
        { name: 'Mléko', packs: 1, packSize: 2000, unit: 'ml' },
      ],
    });
    expect(template.subject).toBe('Objednávka surovin – závoz 2026-12-03 – Pekárna Košile');
    const body = template.body.replace(/\u00a0/g, ' ');
    expect(body).toContain('Mouka pšeničná: 2 × 25 kg');
    expect(body).toContain('Mléko: 1 × 2 l');
  });
});
