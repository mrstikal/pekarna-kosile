import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { EmployeeDto, EmployeeInput, EmployeeUpdateInput, IdSchema } from '@bakery/contracts';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { EmployeesService } from './employees.service';

@Controller('t/:slug/employees')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  list(@Ctx() ctx: RequestContext): Promise<EmployeeDto[]> {
    return this.employees.list(ctx.tenant.id);
  }

  @Post()
  create(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(EmployeeInput)) body: EmployeeInput,
  ): Promise<EmployeeDto> {
    return this.employees.create(ctx.tenant.id, body);
  }

  @Put(':id')
  update(
    @Ctx() ctx: RequestContext,
    @Param('id', new ZodValidationPipe(IdSchema)) id: string,
    @Body(new ZodValidationPipe(EmployeeUpdateInput)) body: EmployeeUpdateInput,
  ): Promise<EmployeeDto> {
    return this.employees.update(ctx.tenant.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Ctx() ctx: RequestContext, @Param('id', new ZodValidationPipe(IdSchema)) id: string): Promise<void> {
    await this.employees.remove(ctx.tenant.id, id);
  }
}
