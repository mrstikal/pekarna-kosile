import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { EmailDto, EmailQuery } from '@bakery/contracts';
import { emailOutbox } from '@bakery/db';
import { desc, eq } from 'drizzle-orm';
import { Inject } from '@nestjs/common';
import type { Db } from '@bakery/db';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx } from '../auth/ctx.decorator';
import type { RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DB } from '../db/db.tokens';
import { TenantGuard } from '../tenancy/tenant.guard';

@Controller('t/:slug/emails')
@UseGuards(TenantGuard, AuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class EmailsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async list(
    @Ctx() ctx: RequestContext,
    @Query(new ZodValidationPipe(EmailQuery)) query: EmailQuery,
  ): Promise<EmailDto[]> {
    const rows = await this.db
      .select()
      .from(emailOutbox)
      .where(eq(emailOutbox.tenantId, ctx.tenant.id))
      .orderBy(desc(emailOutbox.createdAt))
      .limit(query.limit ?? 50);
    return rows.map((row) => ({
      id: row.id,
      to: row.toAddress,
      subject: row.subject,
      body: row.bodyText,
      kind: row.kind,
      transport: row.transport,
      createdAt: row.createdAt.toISOString(),
      deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    }));
  }
}
