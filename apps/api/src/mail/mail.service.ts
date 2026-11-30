import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Db, Tx } from '@bakery/db';
import { emailOutbox } from '@bakery/db';
import { and, eq, isNull, lt, lte, sql } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { DB } from '../db/db.tokens';
import { getSmtpTransport } from './smtp';

export interface SendMailInput {
  tenantId: string;
  to: string;
  subject: string;
  body: string;
  kind: string;
  relatedId?: string | null;
}

@Injectable()
export class MailService {
  suppressed = false;
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly clock: ClockService,
  ) {}

  private bodyText(input: SendMailInput): string {
    return this.config.MAIL_TRANSPORT === 'outbox' ? `${input.body}\n\nOdeslaný e-mail` : input.body;
  }

  async queue(input: SendMailInput, tx?: Tx): Promise<string | null> {
    if (this.suppressed) {
      return null;
    }
    const db = tx ?? this.db;
    const [row] = await db
      .insert(emailOutbox)
      .values({
        tenantId: input.tenantId,
        toAddress: input.to,
        subject: input.subject,
        bodyText: this.bodyText(input),
        kind: input.kind,
        relatedId: input.relatedId ?? null,
        transport: this.config.MAIL_TRANSPORT,
        createdAt: this.clock.now(),
        deliveredAt: null,
      })
      .returning({ id: emailOutbox.id });
    return row.id;
  }

  async deliverQueued(id: string): Promise<boolean> {
    if (this.suppressed) {
      return false;
    }
    const rows = await this.db.select().from(emailOutbox).where(eq(emailOutbox.id, id)).limit(1);
    const row = rows[0];
    if (
      !row ||
      row.deliveredAt !== null ||
      row.transport !== 'smtp' ||
      row.deliveryAttempts >= 3
    ) {
      return false;
    }
    try {
      await getSmtpTransport(this.config).sendMail({
        from: this.config.MAIL_FROM,
        to: row.toAddress,
        subject: row.subject,
        text: row.bodyText,
      });
    } catch (error) {
      await this.db
        .update(emailOutbox)
        .set({ deliveryAttempts: sql`${emailOutbox.deliveryAttempts} + 1` })
        .where(eq(emailOutbox.id, id));
      this.logger.warn(`Odeslání e-mailu ${id} selhalo: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
    await this.db
      .update(emailOutbox)
      .set({
        deliveredAt: this.clock.now(),
        deliveryAttempts: sql`${emailOutbox.deliveryAttempts} + 1`,
      })
      .where(eq(emailOutbox.id, id));
    return true;
  }

  async retryUndelivered(tenantId: string, now = this.clock.now()): Promise<number> {
    if (this.suppressed || this.config.MAIL_TRANSPORT !== 'smtp') {
      return 0;
    }
    const rows = await this.db
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(
        and(
          eq(emailOutbox.tenantId, tenantId),
          eq(emailOutbox.transport, 'smtp'),
          isNull(emailOutbox.deliveredAt),
          lt(emailOutbox.deliveryAttempts, 3),
          lte(emailOutbox.createdAt, new Date(now.getTime() - 60_000)),
        ),
      )
      .limit(3);
    let delivered = 0;
    for (const row of rows) {
      if (await this.deliverQueued(row.id)) {
        delivered += 1;
      }
    }
    return delivered;
  }

  async send(input: SendMailInput, tx?: Tx): Promise<void> {
    if (this.suppressed) {
      return;
    }
    const transport = this.config.MAIL_TRANSPORT;
    const bodyText = this.bodyText(input);

    let deliveredAt: Date | null = null;
    if (transport === 'smtp') {
      await getSmtpTransport(this.config).sendMail({
        from: this.config.MAIL_FROM,
        to: input.to,
        subject: input.subject,
        text: bodyText,
      });
      deliveredAt = this.clock.now();
    }

    const db = tx ?? this.db;
    await db.insert(emailOutbox).values({
      tenantId: input.tenantId,
      toAddress: input.to,
      subject: input.subject,
      bodyText,
      kind: input.kind,
      relatedId: input.relatedId ?? null,
      transport,
      createdAt: this.clock.now(),
      deliveredAt,
    });
  }
}
