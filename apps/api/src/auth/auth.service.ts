import { Inject, Injectable } from '@nestjs/common';
import { MeDto } from '@bakery/contracts';
import { normalizePhone, normalizeSearch } from '@bakery/domain';
import { customerLinkRequests, customers, users } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq } from 'drizzle-orm';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';
import { hashPassword, verifyPassword } from './password';
import type { TenantRow, UserRow } from './request-context';
import { SessionService } from './session.service';

export interface AuthResult {
  me: MeDto;
  token: string;
}

interface PgErrorInfo {
  code?: string;
  constraint?: string;
}

function pgErrorInfo(error: unknown): PgErrorInfo {
  const holder = error as { code?: unknown; cause?: { code?: unknown; constraint?: unknown } };
  const code = holder.cause?.code ?? holder.code;
  const constraint = holder.cause?.constraint;
  return {
    code: typeof code === 'string' ? code : undefined,
    constraint: typeof constraint === 'string' ? constraint : undefined,
  };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly sessions: SessionService,
  ) {}

  async login(tenant: TenantRow, input: { email: string; password: string }): Promise<AuthResult> {
    const email = input.email.toLowerCase().trim();
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.email, email)))
      .limit(1);
    const user = rows[0];
    if (!user || !user.isActive) {
      throw AppError.invalidCredentials();
    }
    if (!(await verifyPassword(input.password, user.passwordHash))) {
      throw AppError.invalidCredentials();
    }
    const token = await this.sessions.create(user.id);
    return { me: await this.toMeDto(tenant.id, user), token };
  }

  async register(
    tenant: TenantRow,
    input: { name: string; email: string; phone: string; password: string; consent: true },
  ): Promise<AuthResult> {
    const phone = normalizePhone(input.phone);
    if (!phone) {
      throw AppError.validation([{ path: 'phone', message: 'Zadejte platné české telefonní číslo.' }]);
    }
    const email = input.email.toLowerCase().trim();

    const existingUser = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.email, email)))
      .limit(1);
    if (existingUser.length > 0) {
      throw AppError.conflict('EMAIL_TAKEN', 'Tento e-mail je již registrován.');
    }

    const passwordHash = await hashPassword(input.password);
    const phoneDigits = phone.replace(/\D/g, '');
    const searchText = normalizeSearch(`${input.name} ${phoneDigits} ${email}`);

    const insertRegistration = async () =>
      this.db.transaction(async (tx) => {
        const existingCustomer = await tx
          .select()
          .from(customers)
          .where(and(eq(customers.tenantId, tenant.id), eq(customers.phone, phone)))
          .limit(1);

        let customerId: string | null = null;
        if (existingCustomer.length === 0) {
          const [customer] = await tx
            .insert(customers)
            .values({
              tenantId: tenant.id,
              name: input.name,
              phone,
              email,
              kind: 'PERSON',
              note: '',
              searchText,
              createdByUserId: null,
            })
            .returning();
          customerId = customer.id;
        }

        const [user] = await tx
          .insert(users)
          .values({
            tenantId: tenant.id,
            email,
            passwordHash,
            role: 'CUSTOMER',
            displayName: input.name,
            customerId,
            isActive: true,
          })
          .returning();

        if (existingCustomer.length > 0) {
          await tx.insert(customerLinkRequests).values({
            tenantId: tenant.id,
            userId: user.id,
            customerId: existingCustomer[0].id,
            status: 'PENDING',
          });
        }

        return user;
      });

    let result: UserRow;
    try {
      result = await insertRegistration();
    } catch (error) {
      const info = pgErrorInfo(error);
      if (info.code === '23505' && info.constraint === 'users_tenant_email_uq') {
        throw AppError.conflict('EMAIL_TAKEN', 'Tento e-mail je již registrován.');
      }
      if (info.code === '23505' && info.constraint === 'customers_tenant_phone_uq') {
        result = await insertRegistration().catch((retryError: unknown) => {
          const retryInfo = pgErrorInfo(retryError);
          if (retryInfo.code === '23505' && retryInfo.constraint === 'users_tenant_email_uq') {
            throw AppError.conflict('EMAIL_TAKEN', 'Tento e-mail je již registrován.');
          }
          throw retryError;
        });
      } else {
        throw error;
      }
    }

    const token = await this.sessions.create(result.id);
    return { me: await this.toMeDto(tenant.id, result), token };
  }

  async toMeDto(tenantId: string, user: UserRow): Promise<MeDto> {
    let customer: MeDto['customer'] = null;
    if (user.customerId) {
      const rows = await this.db
        .select()
        .from(customers)
        .where(and(eq(customers.id, user.customerId), eq(customers.tenantId, tenantId)))
        .limit(1);
      if (rows[0]) {
        customer = { id: rows[0].id, name: rows[0].name, phone: rows[0].phone, email: rows[0].email };
      }
    }

    const pending = await this.db
      .select({ id: customerLinkRequests.id })
      .from(customerLinkRequests)
      .where(
        and(
          eq(customerLinkRequests.userId, user.id),
          eq(customerLinkRequests.tenantId, tenantId),
          eq(customerLinkRequests.status, 'PENDING'),
        ),
      )
      .limit(1);

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      displayName: user.displayName,
      customer,
      pendingLink: pending.length > 0,
    };
  }
}
