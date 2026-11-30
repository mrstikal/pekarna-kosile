import { Inject, Injectable } from '@nestjs/common';
import type { Db, Tx } from '@bakery/db';
import { emailOutbox } from '@bakery/db';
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

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly clock: ClockService,
  ) {}

  async send(input: SendMailInput, tx?: Tx): Promise<void> {
    if (this.suppressed) {
      return;
    }
    const transport = this.config.MAIL_TRANSPORT;
    const bodyText = transport === 'outbox' ? `${input.body}\n\nOdeslaný e-mail` : input.body;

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
