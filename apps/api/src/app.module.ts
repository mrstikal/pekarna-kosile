import { EmployeesModule } from './employees/employees.module';
import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { CommonModule } from './common/common.module';
import { CustomersModule } from './customers/customers.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DbModule } from './db/db.module';
import { DemoModule } from './demo/demo.module';
import { HealthModule } from './health/health.module';
import { CostingModule } from './costing/costing.module';
import { InventoryModule } from './inventory/inventory.module';
import { JobsModule } from './jobs/jobs.module';
import { MailModule } from './mail/mail.module';
import { OperationsModule } from './operations/operations.module';
import { PlanningModule } from './planning/planning.module';
import { ReservationsModule } from './reservations/reservations.module';
import { StandingOrdersModule } from './standing-orders/standing-orders.module';
import { TenancyModule } from './tenancy/tenancy.module';

@Module({
  imports: [
    CommonModule,
    DbModule,
    TenancyModule,
    AuthModule,
    CatalogModule,
    OperationsModule,
    CustomersModule,
    EmployeesModule,
    MailModule,
    InventoryModule,
    CostingModule,
    DashboardModule,
    PlanningModule,
    ReservationsModule,
    StandingOrdersModule,
    DemoModule,
    JobsModule,
    HealthModule,
  ],
})
export class AppModule {}
