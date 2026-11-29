import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { InventoryModule } from '../inventory/inventory.module';
import { AvailabilityService } from './availability.service';
import { CyclesService } from './cycles.service';
import { DemandService } from './demand.service';
import { PlanContextService } from './plan-context.service';
import { PlanPreviewService } from './plan-preview.service';

@Module({
  imports: [CatalogModule, InventoryModule],
  providers: [PlanContextService, DemandService, CyclesService, AvailabilityService, PlanPreviewService],
  exports: [PlanContextService, DemandService, CyclesService, AvailabilityService, PlanPreviewService],
})
export class PlanningModule {}
