import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PlanningModule } from '../planning/planning.module';
import { OverheadsController } from './overheads.controller';
import { OverheadsService } from './overheads.service';
import { PricingController } from './pricing.controller';
import { PricingService } from './pricing.service';

@Module({
  imports: [CatalogModule, PlanningModule],
  controllers: [OverheadsController, PricingController],
  providers: [OverheadsService, PricingService],
  exports: [OverheadsService, PricingService],
})
export class CostingModule {}
