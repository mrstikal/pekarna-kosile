import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { sessions, users } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, gt } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { hashToken } from './password';
import type { UserRow } from './request-context';

const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const SLIDING_REFRESH_MS = 60 * 60 * 1000;

@Injectable()
export class SessionService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
  ) {}

  async create(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    await this.db.insert(sessions).values({
      userId,
      tokenHash: hashToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS),
      lastSeenAt: now,
    });
    return token;
  }

  async resolve(rawToken: string, tenantId: string): Promise<{ user: UserRow; renewed: boolean } | null> {
    const now = this.clock.now();
    const rows = await this.db
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, hashToken(rawToken)), gt(sessions.expiresAt, now)))
      .limit(1);

    const row = rows[0];
    if (!row || !row.user.isActive || row.user.tenantId !== tenantId) {
      return null;
    }

    const renewed = now.getTime() - row.session.lastSeenAt.getTime() > SLIDING_REFRESH_MS;
    if (renewed) {
      await this.db
        .update(sessions)
        .set({ lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS) })
        .where(eq(sessions.id, row.session.id));
    }

    return { user: row.user, renewed };
  }

  async revoke(rawToken: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken)));
  }

  /** Ends every session of a user, e.g. after the owner removed the account or changed its role or password. */
  async revokeAllForUser(userId: string, tx?: Pick<Db, 'delete'>): Promise<void> {
    await (tx ?? this.db).delete(sessions).where(eq(sessions.userId, userId));
  }
}
