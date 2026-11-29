import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  ApplyPriceInput,
  IdSchema,
  PricingDto,
  PricingSimulationDto,
  PricingSimulationInput,
  ProductDto,
} from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { PricingService } from './pricing.service';

@Controller('t/:slug')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get('pricing')
  get(@Ctx() ctx: RequestContext): Promise<PricingDto> {
    return this.pricing.pricing(ctx);
  }

  @Post('pricing/simulate')
  simulate(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(PricingSimulationInput)) body: PricingSimulationInput,
  ): Promise<PricingSimulationDto> {
    return this.pricing.simulate(ctx, body);
  }

  @Post('products/:id/apply-price')
  applyPrice(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(ApplyPriceInput)) body: ApplyPriceInput,
  ): Promise<ProductDto> {
    return this.pricing.applyPrice(ctx, id, body.priceHalers);
  }
}
