import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { IdSchema, ProductDto, ProductInput } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClockService } from '../common/clock.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { ProductsService } from './products.service';

@Controller('t/:slug/products')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly clock: ClockService,
  ) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<ProductDto[]> {
    return this.products.list(ctx.tenant.id);
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(ProductInput)) body: ProductInput,
  ): Promise<ProductDto> {
    return this.products.create(ctx.tenant.id, body, this.clock.today(ctx.settings.timezone));
  }

  @Get(':id')
  detail(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<ProductDto> {
    return this.products.detail(ctx.tenant.id, id);
  }

  @Put(':id')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(ProductInput)) body: ProductInput,
  ): Promise<ProductDto> {
    return this.products.update(ctx.tenant.id, id, body, this.clock.today(ctx.settings.timezone));
  }
}
