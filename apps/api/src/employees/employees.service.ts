import { Inject, Injectable } from '@nestjs/common';
import { EmployeeDto, EmployeeInput, EmployeeRole, EmployeeUpdateInput } from '@bakery/contracts';
import { users } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, inArray } from 'drizzle-orm';
import { hashPassword } from '../auth/password';
import { SessionService } from '../auth/session.service';
import { ClockService } from '../common/clock.service';
import { AppError } from '../common/errors';
import { DB } from '../db/db.tokens';

const EMPLOYEE_ROLES: EmployeeRole[] = ['STAFF', 'BAKER'];
const EMAIL_CONSTRAINT = 'users_tenant_email_uq';

type UserRow = typeof users.$inferSelect;

function isEmailConflict(error: unknown): boolean {
  const holder = error as { code?: unknown; cause?: { code?: unknown; constraint?: unknown } };
  return (holder.cause?.code ?? holder.code) === '23505' && holder.cause?.constraint === EMAIL_CONSTRAINT;
}

function emailTaken(): AppError {
  return AppError.conflict('EMAIL_TAKEN', 'Tento e-mail už používá jiný účet.');
}

function toDto(row: UserRow): EmployeeDto {
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    role: row.role as EmployeeRole,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Owner-managed employee accounts (STAFF = prodavač(ka), BAKER = pekař(ka)). Removing an employee deactivates the
 * account instead of deleting the row, because the user id is referenced by reservation, order and stock history.
 * Every change that affects access ends the employee's sessions.
 */
@Injectable()
export class EmployeesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly sessions: SessionService,
    private readonly clock: ClockService,
  ) {}

  async list(tenantId: string): Promise<EmployeeDto[]> {
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.isActive, true), inArray(users.role, EMPLOYEE_ROLES)));
    return rows.map(toDto).sort((a, b) => a.displayName.localeCompare(b.displayName, 'cs'));
  }

  async create(tenantId: string, input: EmployeeInput): Promise<EmployeeDto> {
    const email = input.email.toLowerCase().trim();
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.db.transaction(async (tx) => {
        const existing = await tx
          .select()
          .from(users)
          .where(and(eq(users.tenantId, tenantId), eq(users.email, email)))
          .for('update');
        const current = existing[0];
        if (current) {
          // A removed employee with the same e-mail is restored; any other account keeps its e-mail.
          if (current.isActive || !EMPLOYEE_ROLES.includes(current.role as EmployeeRole)) {
            throw emailTaken();
          }
          const [restored] = await tx
            .update(users)
            .set({ displayName: input.displayName, role: input.role, passwordHash, isActive: true, customerId: null })
            .where(eq(users.id, current.id))
            .returning();
          await this.sessions.revokeAllForUser(current.id, tx);
          return toDto(restored);
        }
        const [created] = await tx
          .insert(users)
          .values({
            tenantId,
            email,
            passwordHash,
            role: input.role,
            displayName: input.displayName,
            isActive: true,
            createdAt: this.clock.now(),
          })
          .returning();
        return toDto(created);
      });
    } catch (error) {
      if (isEmailConflict(error)) {
        throw emailTaken();
      }
      throw error;
    }
  }

  async update(tenantId: string, id: string, input: EmployeeUpdateInput): Promise<EmployeeDto> {
    const email = input.email.toLowerCase().trim();
    const passwordHash = input.password ? await hashPassword(input.password) : null;
    try {
      return await this.db.transaction(async (tx) => {
        const current = await this.lockEmployee(tx, tenantId, id);
        const accessChanged = current.role !== input.role || current.email !== email || passwordHash !== null;
        const [updated] = await tx
          .update(users)
          .set({
            displayName: input.displayName,
            email,
            role: input.role,
            ...(passwordHash ? { passwordHash } : {}),
          })
          .where(eq(users.id, id))
          .returning();
        if (accessChanged) {
          await this.sessions.revokeAllForUser(id, tx);
        }
        return toDto(updated);
      });
    } catch (error) {
      if (isEmailConflict(error)) {
        throw emailTaken();
      }
      throw error;
    }
  }

  async remove(tenantId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.lockEmployee(tx, tenantId, id);
      await tx.update(users).set({ isActive: false }).where(eq(users.id, id));
      await this.sessions.revokeAllForUser(id, tx);
    });
  }

  private async lockEmployee(tx: Pick<Db, 'select'>, tenantId: string, id: string): Promise<UserRow> {
    const rows = await tx
      .select()
      .from(users)
      .where(
        and(
          eq(users.id, id),
          eq(users.tenantId, tenantId),
          eq(users.isActive, true),
          inArray(users.role, EMPLOYEE_ROLES),
        ),
      )
      .for('update');
    if (!rows[0]) {
      throw AppError.notFound('Zaměstnanec');
    }
    return rows[0];
  }
}
