import { Inject, Injectable } from '@nestjs/common';
import type { AvailabilityDto, AvailabilityProductDto } from '@bakery/contracts';
import type { SlotDef } from '@bakery/domain';
import { addDays, dayInfo, slotAvailability } from '@bakery/domain';
import { pickupSlots } from '@bakery/db';
import type { Db } from '@bakery/db';
import { asc, eq } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { AvailabilityService } from '../planning/availability.service';
import { CyclesService } from '../planning/cycles.service';

function toSlotDef(row: typeof pickupSlots.$inferSelect): SlotDef {
  return { id: row.id, startMinute: row.startMinute, endMinute: row.endMinute, sortOrder: row.sortOrder };
}

@Injectable()
export class ReservationAvailabilityService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly availability: AvailabilityService,
    private readonly cycles: CyclesService,
  ) {}

  async availabilityForDay(
    tenantId: string,
    date: string,
    channel: 'ONLINE' | 'PHONE',
    onlineOnly: boolean,
    timezone: string,
  ): Promise<AvailabilityDto> {
    const { input, free, reasons } = await this.availability.compute(tenantId, date);
    const now = this.clock.business(timezone);
    const slotRows = await this.db
      .select()
      .from(pickupSlots)
      .where(eq(pickupSlots.tenantId, tenantId))
      .orderBy(asc(pickupSlots.sortOrder));

    const productsDto: AvailabilityProductDto[] = [];
    for (const product of input.ctx.products) {
      if (onlineOnly && !product.onlineReservable) {
        continue;
      }
      const horizon =
        product.category === 'SEASONAL'
          ? input.ctx.settings.seasonalHorizonDays
          : input.ctx.settings.horizonDays;
      let unavailableReason = reasons[product.id] ?? null;
      if (date > addDays(now.date, horizon)) {
        unavailableReason = 'BEYOND_HORIZON';
      }
      const slots = slotRows.map((row) => ({
        slotId: row.id,
        available:
          unavailableReason === 'BEYOND_HORIZON'
            ? 0
            : slotAvailability(input, product, toSlotDef(row), free, channel, now),
      }));
      productsDto.push({
        productId: product.id,
        state: unavailableReason === null ? 'OPEN' : 'CLOSED',
        unavailableReason,
        slots,
      });
    }

    return {
      date,
      day: dayInfo(date, input.ctx.calendar),
      cycleClosed: await this.cycles.isClosed(tenantId, date),
      products: productsDto,
    };
  }
}
