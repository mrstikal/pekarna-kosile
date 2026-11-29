import { Inject, Injectable } from '@nestjs/common';
import { isMomentReached, orderReminderMoment } from '@bakery/domain';
import { purchaseOrders, tenantSettings, users } from '@bakery/db';
import type { Db } from '@bakery/db';
import { and, eq, isNull } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { MailService } from '../mail/mail.service';
import { orderReminder } from '../mail/templates';
import { TenantService } from '../tenancy/tenant.service';

@Injectable()
export class RemindersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly mail: MailService,
    private readonly tenantService: TenantService,
  ) {}

  async sendDue(tenantId: string): Promise<number> {
    const settingsRows = await this.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, tenantId))
      .limit(1);
    const settingsRow = settingsRows[0];
    if (!settingsRow) {
      return 0;
    }
    const settings = this.tenantService.toOperationsSettings(settingsRow);
    const now = this.clock.business(settingsRow.timezone);

    const draftOrders = await this.db
      .select()
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.tenantId, tenantId),
          eq(purchaseOrders.status, 'DRAFT'),
          isNull(purchaseOrders.reminderSentAt),
        ),
      );
    if (draftOrders.length === 0) {
      return 0;
    }
    const owners = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.role, 'OWNER'), eq(users.isActive, true)));
    if (owners.length === 0) {
      return 0;
    }

    let sent = 0;
    for (const order of draftOrders) {
      if (!isMomentReached(now, orderReminderMoment(order.deliveryDate, settings))) {
        continue;
      }
      const template = orderReminder({ deliveryDate: order.deliveryDate });
      for (const owner of owners) {
        await this.mail.send({
          tenantId,
          to: owner.email,
          subject: template.subject,
          body: template.body,
          kind: 'orderReminder',
          relatedId: order.id,
        });
      }
      await this.db
        .update(purchaseOrders)
        .set({ reminderSentAt: this.clock.now() })
        .where(and(eq(purchaseOrders.tenantId, tenantId), eq(purchaseOrders.id, order.id)));
      sent += 1;
    }
    return sent;
  }
}
