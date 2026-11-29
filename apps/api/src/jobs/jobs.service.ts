import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { tenantSettings, tenants } from '@bakery/db';
import type { Db } from '@bakery/db';
import { eq } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { DB } from '../db/db.tokens';
import { ConsumptionService } from '../inventory/consumption.service';
import { RemindersService } from '../inventory/reminders.service';
import { CyclesService } from '../planning/cycles.service';
import { ReservationsService } from '../reservations/reservations.service';
import { MaterializerService } from '../standing-orders/materializer.service';
import { JobRunsService } from './job-runs.service';

interface TenantScope {
  id: string;
  timezone: string;
}

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clock: ClockService,
    private readonly cycles: CyclesService,
    private readonly reservations: ReservationsService,
    private readonly consumption: ConsumptionService,
    private readonly reminders: RemindersService,
    private readonly materializer: MaterializerService,
    private readonly jobRuns: JobRunsService,
  ) {}

  @Cron('0 * * * * *')
  async handleCron(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      await this.runTick();
    } catch (error) {
      this.logger.error(`Job tick selhal: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async tenants(): Promise<TenantScope[]> {
    const rows = await this.db
      .select({ id: tenants.id, timezone: tenantSettings.timezone })
      .from(tenants)
      .innerJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id));
    return rows;
  }

  async runTick(): Promise<Record<string, number>> {
    const counts: Record<string, number> = {
      cycles: 0,
      noShows: 0,
      consumption: 0,
      reminders: 0,
      standingOrders: 0,
    };
    const scopes = await this.tenants();

    for (const tenant of scopes) {
      try {
        counts.cycles += await this.cycles.ensureDueCyclesClosed(tenant.id);
      } catch (error) {
        this.logger.error(`Uzávěrka cyklů selhala pro ${tenant.id}: ${String(error)}`);
      }
    }
    for (const tenant of scopes) {
      try {
        counts.noShows += await this.reservations.markNoShows(tenant.id);
      } catch (error) {
        this.logger.error(`Označení nevyzvednutých selhalo pro ${tenant.id}: ${String(error)}`);
      }
    }
    for (const tenant of scopes) {
      try {
        counts.consumption += await this.consumption.postDue(tenant.id);
      } catch (error) {
        this.logger.error(`Výdej spotřeby selhal pro ${tenant.id}: ${String(error)}`);
      }
    }
    for (const tenant of scopes) {
      try {
        counts.reminders += await this.reminders.sendDue(tenant.id);
      } catch (error) {
        this.logger.error(`Připomínky objednávek selhaly pro ${tenant.id}: ${String(error)}`);
      }
    }
    for (const tenant of scopes) {
      try {
        const today = this.clock.today(tenant.timezone);
        await this.jobRuns.once(tenant.id, `standing:${today}`, async () => {
          counts.standingOrders += await this.materializer.materializeAll(tenant.id);
        });
      } catch (error) {
        this.logger.error(`Materializace stálých objednávek selhala pro ${tenant.id}: ${String(error)}`);
      }
    }

    this.logger.log(
      `Job tick: cykly=${counts.cycles}, nevyzvednuté=${counts.noShows}, spotřeba=${counts.consumption}, ` +
        `připomínky=${counts.reminders}, stálé objednávky=${counts.standingOrders}`,
    );
    return counts;
  }
}
