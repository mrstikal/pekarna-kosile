import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  BakeProgramInput,
  CalendarQuery,
  ExceptionInput,
  IdSchema,
  LocalDateSchema,
  OperationsDto,
  ResourceInput,
  SettingsInput,
  ShiftsInput,
  SlotsInput,
  WaveInput,
} from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ClockService } from '../common/clock.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { OperationsService } from './operations.service';

@Controller('t/:slug')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class OperationsController {
  constructor(
    private readonly operations: OperationsService,
    private readonly clock: ClockService,
  ) {}

  private today(ctx: RequestContext): string {
    return this.clock.today(ctx.settings.timezone);
  }

  @Get('operations')
  getOperations(@Ctx() ctx: RequestContext): Promise<OperationsDto> {
    return this.operations.getOperations(ctx.tenant.id, this.today(ctx));
  }

  @Put('settings')
  updateSettings(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(SettingsInput)) body: SettingsInput,
  ): Promise<OperationsDto> {
    return this.operations.updateSettings(ctx.tenant.id, body, this.today(ctx));
  }

  @Put('resources/:id')
  updateResource(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(ResourceInput)) body: ResourceInput,
  ): Promise<OperationsDto> {
    return this.operations.updateResource(ctx.tenant.id, id, body, this.today(ctx));
  }

  @Put('bake-programs/:id')
  updateBakeProgram(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(BakeProgramInput)) body: BakeProgramInput,
  ): Promise<OperationsDto> {
    return this.operations.updateBakeProgram(ctx.tenant.id, id, body, this.today(ctx));
  }

  @Put('waves/:id')
  updateWave(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(WaveInput)) body: WaveInput,
  ): Promise<OperationsDto> {
    return this.operations.updateWave(ctx.tenant.id, id, body, this.today(ctx));
  }

  @Put('slots')
  updateSlots(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(SlotsInput)) body: SlotsInput,
  ): Promise<OperationsDto> {
    return this.operations.updateSlots(ctx.tenant.id, body, this.today(ctx));
  }

  @Put('shifts')
  updateShifts(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(ShiftsInput)) body: ShiftsInput,
  ): Promise<OperationsDto> {
    return this.operations.updateShifts(ctx.tenant.id, body, this.today(ctx));
  }

  @Post('calendar-exceptions')
  upsertException(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(ExceptionInput)) body: ExceptionInput,
  ): Promise<OperationsDto> {
    return this.operations.upsertException(ctx.tenant.id, body, this.today(ctx));
  }

  @Delete('calendar-exceptions/:date')
  deleteException(
    @Ctx() ctx: RequestContext,
    @Param('date', new ZodValidationPipe(LocalDateSchema)) date: string,
  ): Promise<OperationsDto> {
    return this.operations.deleteException(ctx.tenant.id, date, this.today(ctx));
  }
}
