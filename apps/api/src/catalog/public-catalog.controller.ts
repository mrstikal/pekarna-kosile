import { Controller, Get, UseGuards } from '@nestjs/common';
import { AllergenDto, PublicProductDto } from '@bakery/contracts';
import { ALLERGENS } from '@bakery/domain';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ProductsService } from './products.service';

@Controller('t/:slug')
@UseGuards(TenantGuard)
export class PublicCatalogController {
  constructor(private readonly products: ProductsService) {}

  @Get('public/catalog')
  catalog(@Ctx() ctx: RequestContext): Promise<PublicProductDto[]> {
    return this.products.publicList(ctx.tenant.id);
  }
}

@Controller('t/:slug/allergens')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF', 'BAKER', 'CUSTOMER')
export class AllergensController {
  @Get()
  list(): AllergenDto[] {
    return ALLERGENS.map((allergen) => ({ code: allergen.code, name: allergen.name }));
  }
}
