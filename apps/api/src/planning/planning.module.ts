import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { InventoryModule } from '../inventory/inventory.module';
import { AvailabilityService } from './availability.service';
import { ClosuresController } from './closures.controller';
import { ClosuresService } from './closures.service';
import { CyclesService } from './cycles.service';
import { DemandService } from './demand.service';
import { PlanContextService } from './plan-context.service';
import { PlanPreviewService } from './plan-preview.service';
import { PlanViewService } from './plan-view.service';
import { PlansController } from './plans.controller';

@Module({
  imports: [CatalogModule, InventoryModule],
  controllers: [PlansController, ClosuresController],
  providers: [
    PlanContextService,
    DemandService,
    CyclesService,
    AvailabilityService,
    PlanPreviewService,
    PlanViewService,
    ClosuresService,
  ],
  exports: [
    PlanContextService,
    DemandService,
    CyclesService,
    AvailabilityService,
    PlanPreviewService,
    PlanViewService,
    ClosuresService,
  ],
})
export class PlanningModule {}
