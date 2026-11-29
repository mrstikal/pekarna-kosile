import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { IdSchema } from '@bakery/contracts';
import { IngredientDto, IngredientInput, IngredientPriceInput } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { ClockService } from '../common/clock.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../tenancy/tenant.guard';
import { IngredientsService } from './ingredients.service';

@Controller('t/:slug/ingredients')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class IngredientsController {
  constructor(
    private readonly ingredients: IngredientsService,
    private readonly clock: ClockService,
  ) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<IngredientDto[]> {
    return this.ingredients.list(ctx.tenant.id);
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(IngredientInput)) body: IngredientInput,
  ): Promise<IngredientDto> {
    return this.ingredients.create(ctx.tenant.id, body, this.clock.today(ctx.settings.timezone));
  }

  @Get(':id')
  detail(@Ctx() ctx: RequestContext, @Param('id', new ZodValidationPipe(IdSchema)) id: string) {
    return this.ingredients.detail(ctx.tenant.id, id);
  }

  @Put(':id')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(IngredientInput)) body: IngredientInput,
  ): Promise<IngredientDto> {
    return this.ingredients.update(ctx.tenant.id, id, body, this.clock.today(ctx.settings.timezone));
  }

  @Post(':id/price')
  addPrice(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(IngredientPriceInput)) body: IngredientPriceInput,
  ) {
    return this.ingredients.addPrice(ctx.tenant.id, id, body, this.clock.today(ctx.settings.timezone));
  }
}
