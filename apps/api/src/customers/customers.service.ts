import { Inject, Injectable } from '@nestjs/common';
import {
  CustomerDetailDto,
  CustomerDto,
  CustomerInput,
  CustomerPatchInput,
  LinkRequestDto,
  LinkRequestQuery,
} from '@bakery/contracts';
import { addDays, normalizePhone, normalizeSearch } from '@bakery/domain';
import type { Db, Tx } from '@bakery/db';
import { customerLinkRequests, customers, reservations, tenantSettings, tenants, users } from '@bakery/db';
import { and, asc, desc, eq, gte, ne } from 'drizzle-orm';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { MailService } from '../mail/mail.service';
import { linkApproved } from '../mail/templates';

type CustomerRow = typeof customers.$inferSelect;

export interface CustomerDtoOptions {
  today: string;
  noShowWindowDays: number;
  noShowBlockThreshold: number;
}

function pgConstraint(error: unknown): string | undefined {
  const holder = error as { cause?: { code?: unknown; constraint?: unknown }; code?: unknown; constraint?: unknown };
  if (holder.cause?.code === '23505' && typeof holder.cause.constraint === 'string') {
    return holder.cause.constraint;
  }
  if (holder.code === '23505' && typeof holder.constraint === 'string') {
    return holder.constraint;
  }
  return undefined;
}

@Injectable()
export class CustomersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly mail: MailService,
  ) {}

  private async toDto(tenantId: string, row: CustomerRow, opts: CustomerDtoOptions): Promise<CustomerDto> {
    const linked = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.customerId, row.id), eq(users.isActive, true)))
      .limit(1);
    const noShows = await this.db
      .select({ id: reservations.id })
      .from(reservations)
      .where(
        and(
          eq(reservations.tenantId, tenantId),
          eq(reservations.customerId, row.id),
          eq(reservations.status, 'NO_SHOW'),
          gte(reservations.date, addDays(opts.today, -opts.noShowWindowDays)),
        ),
      );
    const noShowCount = noShows.length;
    return {
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      kind: row.kind as 'PERSON' | 'BUSINESS',
      note: row.note,
      isLinked: linked.length > 0,
      noShowCount,
      blockedOnline: noShowCount >= opts.noShowBlockThreshold,
    };
  }

  private async requireCustomer(tenantId: string, id: string): Promise<CustomerRow> {
    const rows = await this.db
      .select()
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.id, id)))
      .limit(1);
    if (!rows[0]) {
      throw AppError.notFound('Zákazník');
    }
    return rows[0];
  }

  async list(tenantId: string, query: { q?: string }, opts: CustomerDtoOptions): Promise<CustomerDto[]> {
    const rows = await this.db.select().from(customers).where(eq(customers.tenantId, tenantId));
    let filtered = rows;
    if (query.q !== undefined && query.q.trim() !== '') {
      const digits = query.q.replace(/\D/g, '');
      const normalized = normalizeSearch(query.q);
      if (digits.length >= 3) {
        filtered = rows.filter((row) => row.phone.replace(/\D/g, '').includes(digits));
      } else {
        filtered = rows.filter((row) => row.searchText.includes(normalized));
      }
    }
    const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'cs')).slice(0, 20);
    return Promise.all(sorted.map((row) => this.toDto(tenantId, row, opts)));
  }

  async create(
    tenantId: string,
    input: CustomerInput,
    actorUserId: string,
    opts: CustomerDtoOptions,
  ): Promise<CustomerDto> {
    const phone = normalizePhone(input.phone);
    if (!phone) {
      throw AppError.validation([{ path: 'phone', message: 'Zadejte platné české telefonní číslo.' }]);
    }
    const email = input.email && input.email !== '' ? input.email : null;
    const phoneDigits = phone.replace(/\D/g, '');

    const duplicate = await this.db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.phone, phone)))
      .limit(1);
    if (duplicate.length > 0) {
      throw AppError.conflict('PHONE_TAKEN', 'Zákazník s tímto telefonem už existuje.');
    }

    try {
      const [row] = await this.db
        .insert(customers)
        .values({
          tenantId,
          name: input.name,
          phone,
          email,
          kind: input.kind,
          note: input.note ?? '',
          searchText: normalizeSearch(`${input.name} ${phoneDigits} ${email ?? ''}`),
          createdByUserId: actorUserId,
        })
        .returning();
      return this.toDto(tenantId, row, opts);
    } catch (error) {
      if (pgConstraint(error) === 'customers_tenant_phone_uq') {
        throw AppError.conflict('PHONE_TAKEN', 'Zákazník s tímto telefonem už existuje.');
      }
      throw error;
    }
  }

  async detail(tenantId: string, id: string, opts: CustomerDtoOptions): Promise<CustomerDetailDto> {
    const row = await this.requireCustomer(tenantId, id);
    const recent = await this.db
      .select({
        id: reservations.id,
        number: reservations.number,
        date: reservations.date,
        status: reservations.status,
        totalHalers: reservations.totalHalers,
      })
      .from(reservations)
      .where(and(eq(reservations.tenantId, tenantId), eq(reservations.customerId, id)))
      .orderBy(desc(reservations.date), desc(reservations.number))
      .limit(10);
    return { ...(await this.toDto(tenantId, row, opts)), recentReservations: recent };
  }

  async patch(
    tenantId: string,
    id: string,
    input: CustomerPatchInput,
    opts: CustomerDtoOptions,
  ): Promise<CustomerDto> {
    const existing = await this.requireCustomer(tenantId, id);
    const email = input.email === undefined ? existing.email : input.email === '' ? null : input.email;
    const name = input.name ?? existing.name;
    const [row] = await this.db
      .update(customers)
      .set({
        name,
        email,
        kind: input.kind ?? existing.kind,
        note: input.note ?? existing.note,
        searchText: normalizeSearch(`${name} ${existing.phone.replace(/\D/g, '')} ${email ?? ''}`),
      })
      .where(and(eq(customers.tenantId, tenantId), eq(customers.id, id)))
      .returning();
    return this.toDto(tenantId, row, opts);
  }

  async listLinkRequests(tenantId: string, query: LinkRequestQuery): Promise<LinkRequestDto[]> {
    const rows = await this.db
      .select({ request: customerLinkRequests, user: users, customer: customers })
      .from(customerLinkRequests)
      .innerJoin(users, eq(users.id, customerLinkRequests.userId))
      .innerJoin(customers, eq(customers.id, customerLinkRequests.customerId))
      .where(
        query.status
          ? and(eq(customerLinkRequests.tenantId, tenantId), eq(customerLinkRequests.status, query.status))
          : eq(customerLinkRequests.tenantId, tenantId),
      )
      .orderBy(desc(customerLinkRequests.createdAt));
    return rows.map((row) => ({
      id: row.request.id,
      status: row.request.status,
      createdAt: row.request.createdAt.toISOString(),
      user: { id: row.user.id, email: row.user.email, displayName: row.user.displayName },
      customer: { id: row.customer.id, name: row.customer.name, phone: row.customer.phone },
    }));
  }

  private async lockedPendingRequest(tx: Tx, tenantId: string, id: string) {
    const rows = await tx
      .select({ request: customerLinkRequests, user: users, customer: customers })
      .from(customerLinkRequests)
      .innerJoin(users, eq(users.id, customerLinkRequests.userId))
      .innerJoin(customers, eq(customers.id, customerLinkRequests.customerId))
      .where(and(eq(customerLinkRequests.tenantId, tenantId), eq(customerLinkRequests.id, id)))
      .limit(1)
      .for('update', { of: [customerLinkRequests] });
    const row = rows[0];
    if (!row) {
      throw AppError.notFound('Žádost o propojení');
    }
    if (row.request.status !== 'PENDING') {
      throw AppError.conflict('INVALID_TRANSITION', 'Tuto změnu stavu nelze provést.');
    }
    return row;
  }

  private toLinkRequestDto(row: {
    request: typeof customerLinkRequests.$inferSelect;
    user: typeof users.$inferSelect;
    customer: typeof customers.$inferSelect;
  }): LinkRequestDto {
    return {
      id: row.request.id,
      status: row.request.status,
      createdAt: row.request.createdAt.toISOString(),
      user: { id: row.user.id, email: row.user.email, displayName: row.user.displayName },
      customer: { id: row.customer.id, name: row.customer.name, phone: row.customer.phone },
    };
  }

  async approveLinkRequest(
    tenantId: string,
    id: string,
    actorUserId: string,
    now: Date,
  ): Promise<LinkRequestDto> {
    let outboxId: string | null = null;
    await this.db.transaction(async (tx) => {
      const row = await this.lockedPendingRequest(tx, tenantId, id);

      const customerRows = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.tenantId, tenantId), eq(customers.id, row.customer.id)))
        .limit(1)
        .for('update');
      const customer = customerRows[0];
      if (!customer) {
        throw AppError.notFound('Zákazník');
      }
      const userRows = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, row.user.id)))
        .limit(1)
        .for('update');
      const user = userRows[0];
      if (!user) {
        throw AppError.notFound('Uživatel');
      }

      const other = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            eq(users.customerId, customer.id),
            eq(users.isActive, true),
            ne(users.id, user.id),
          ),
        )
        .limit(1);
      if (other.length > 0) {
        throw AppError.conflict('CUSTOMER_ALREADY_LINKED', 'Zákazník už má propojený účet.');
      }

      await tx.update(users).set({ customerId: customer.id }).where(eq(users.id, user.id));
      if (!customer.email) {
        await tx
          .update(customers)
          .set({
            email: user.email,
            searchText: normalizeSearch(
              `${customer.name} ${customer.phone.replace(/\D/g, '')} ${user.email}`,
            ),
          })
          .where(eq(customers.id, customer.id));
      }
      await tx
        .update(customerLinkRequests)
        .set({ status: 'APPROVED', decidedAt: now, decidedByUserId: actorUserId })
        .where(and(eq(customerLinkRequests.id, id), eq(customerLinkRequests.status, 'PENDING')));

      const [tenantRow] = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
      const [settingsRow] = await tx
        .select()
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, tenantId))
        .limit(1);
      const template = linkApproved({
        customerName: customer.name,
        bakeryName: tenantRow?.name ?? '',
        contactPhone: settingsRow?.contactPhone ?? '',
      });
      outboxId = await this.mail.queue(
        {
          tenantId,
          to: user.email,
          subject: template.subject,
          body: template.body,
          kind: 'linkApproved',
          relatedId: id,
        },
        tx,
      );
    });

    if (outboxId) {
      void this.mail.deliverQueued(outboxId).catch(() => undefined);
    }

    const updated = await this.db
      .select({ request: customerLinkRequests, user: users, customer: customers })
      .from(customerLinkRequests)
      .innerJoin(users, eq(users.id, customerLinkRequests.userId))
      .innerJoin(customers, eq(customers.id, customerLinkRequests.customerId))
      .where(and(eq(customerLinkRequests.tenantId, tenantId), eq(customerLinkRequests.id, id)))
      .limit(1);
    const result = updated[0];
    if (!result) {
      throw AppError.notFound('Žádost o propojení');
    }
    return this.toLinkRequestDto(result);
  }

  async rejectLinkRequest(tenantId: string, id: string, actorUserId: string, now: Date): Promise<LinkRequestDto> {
    const row = await this.db.transaction(async (tx) => {
      const locked = await this.lockedPendingRequest(tx, tenantId, id);
      await tx
        .update(customerLinkRequests)
        .set({ status: 'REJECTED', decidedAt: now, decidedByUserId: actorUserId })
        .where(and(eq(customerLinkRequests.id, id), eq(customerLinkRequests.status, 'PENDING')));
      return locked;
    });
    return { ...this.toLinkRequestDto(row), status: 'REJECTED' };
  }
}
