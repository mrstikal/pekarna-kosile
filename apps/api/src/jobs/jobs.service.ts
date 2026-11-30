import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { toBusinessMoment } from '@bakery/domain';
import { demoResets, tenantSettings, tenants } from '@bakery/db';
import type { Db } from '@bakery/db';
import { desc, eq } from 'drizzle-orm';
import { ClockService } from '../common/clock.service';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { DB } from '../db/db.tokens';
import { DemoService } from '../demo/demo.service';
import { ConsumptionService } from '../inventory/consumption.service';
import { RemindersService } from '../inventory/reminders.service';
import { MailService } from '../mail/mail.service';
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
    private readonly mail: MailService,
    private readonly demo: DemoService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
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
      retriedMails: 0,
      standingOrders: 0,
      demoReset: 0,
    };
    if (this.demo.status().running) {
      this.logger.log('Job tick přeskočen: probíhá obnova dema.');
      return counts;
    }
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
    for (const tenant of scopes) {
      try {
        counts.retriedMails += await this.mail.retryUndelivered(tenant.id);
      } catch (error) {
        this.logger.error(`Opakované odeslání e-mailů selhalo pro ${tenant.id}: ${String(error)}`);
      }
    }

    if (this.config.DEMO_MODE) {
      const timezone = scopes[0]?.timezone ?? 'Europe/Prague';
      const business = this.clock.business(timezone);
      if (business.minute >= 120) {
        const attemptRows = await this.db
          .select({
            startedAt: demoResets.startedAt,
            finishedAt: demoResets.finishedAt,
            error: demoResets.error,
          })
          .from(demoResets)
          .orderBy(desc(demoResets.startedAt));
        const todayAttempts = attemptRows.filter(
          (row) => toBusinessMoment(row.startedAt, timezone).date === business.date,
        );
        const latest = todayAttempts[0];
        const retryAfterFailure =
          latest !== undefined &&
          latest.finishedAt === null &&
          todayAttempts.length < 3 &&
          this.clock.now().getTime() - latest.startedAt.getTime() >= 60 * 60 * 1000;
        if (latest === undefined || retryAfterFailure) {
          this.demo.startReset();
          counts.demoReset = 1;
        }
      }
    }

    this.logger.log(
      `Job tick: cykly=${counts.cycles}, nevyzvednuté=${counts.noShows}, spotřeba=${counts.consumption}, ` +
        `připomínky=${counts.reminders}, stálé objednávky=${counts.standingOrders}`,
    );
    return counts;
  }
}
