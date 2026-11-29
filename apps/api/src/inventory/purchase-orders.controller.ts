import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  IdSchema,
  OrderLinesInput,
  PurchaseOrderDto,
  PurchaseOrderQuery,
  PurchaseOrderSummaryDto,
  ReceiveInput,
} from '@bakery/contracts';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { PurchaseOrdersService } from './purchase-orders.service';

@Controller('t/:slug/purchase-orders')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'BAKER')
export class PurchaseOrdersController {
  constructor(private readonly orders: PurchaseOrdersService) {}

  @Get()
  list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(PurchaseOrderQuery)) query: PurchaseOrderQuery,
  ): Promise<PurchaseOrderSummaryDto[]> {
    return this.orders.list(ctx.tenant.id, query, ctx.settings.timezone);
  }

  @Get(':id')
  get(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<PurchaseOrderDto> {
    return this.orders.get(ctx.tenant.id, id);
  }

  @Put(':id/lines')
  @Roles('OWNER')
  updateLines(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(OrderLinesInput)) body: OrderLinesInput,
  ): Promise<PurchaseOrderDto> {
    return this.orders.updateLines(ctx.tenant.id, id, body);
  }

  @Post(':id/send')
  @Roles('OWNER')
  send(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
  ): Promise<PurchaseOrderDto> {
    return this.orders.send(ctx.tenant.id, id, ctx.user?.id ?? null);
  }

  @Post(':id/receive')
  receive(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(ReceiveInput)) body: ReceiveInput,
  ): Promise<PurchaseOrderDto> {
    return this.orders.receive(ctx.tenant.id, id, body, ctx.user?.id ?? null);
  }

  @Get(':id/csv')
  @Roles('OWNER')
  async csv(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const csv = await this.orders.csv(ctx.tenant.id, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${csv.filename}"`);
    return csv.content;
  }
}
