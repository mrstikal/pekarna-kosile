import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { ConsumptionService } from './consumption.service';
import { PurchaseOrdersController } from './purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders.service';
import { RemindersService } from './reminders.service';
import { StockController } from './stock.controller';
import { StockService } from './stock.service';

@Module({
  imports: [CatalogModule],
  controllers: [StockController, PurchaseOrdersController],
  providers: [StockService, PurchaseOrdersService, ConsumptionService, RemindersService],
  exports: [StockService, PurchaseOrdersService, ConsumptionService, RemindersService],
})
export class InventoryModule {}
