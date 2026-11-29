import { Global, Module } from '@nestjs/common';
import { MetaController } from './meta.controller';
import { TenantGuard } from './tenant.guard';
import { TenantService } from './tenant.service';

@Global()
@Module({
  controllers: [MetaController],
  providers: [TenantService, TenantGuard],
  exports: [TenantService, TenantGuard],
})
export class TenancyModule {}
