import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import {
  AdjustmentInput,
  MovementDto,
  MovementQuery,
  StockLevelDto,
  WriteOffInput,
} from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { StockService } from './stock.service';

@Controller('t/:slug/stock')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'BAKER')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<StockLevelDto[]> {
    return this.stock.list(ctx.tenant.id);
  }

  @Get('movements')
  movements(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(MovementQuery)) query: MovementQuery,
  ): Promise<MovementDto[]> {
    return this.stock.movements(ctx.tenant.id, query, ctx.settings.timezone);
  }

  @Post('adjustments')
  adjustment(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(AdjustmentInput)) body: AdjustmentInput,
  ): Promise<StockLevelDto> {
    return this.stock.adjustment(ctx.tenant.id, body, ctx.user?.id ?? null);
  }

  @Post('write-offs')
  writeOff(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(WriteOffInput)) body: WriteOffInput,
  ): Promise<StockLevelDto> {
    return this.stock.writeOff(ctx.tenant.id, body, ctx.user?.id ?? null);
  }
}
