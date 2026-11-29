import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AppError } from '../common/errors';
import type { RequestWithContext } from '../auth/request-context';
import { TenantService } from './tenant.service';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly tenantService: TenantService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const slug = request.params?.slug;
    if (typeof slug !== 'string' || slug.length === 0) {
      throw AppError.notFound('Pekárna');
    }
    const found = await this.tenantService.findBySlug(slug);
    if (!found) {
      throw AppError.notFound('Pekárna');
    }
    request.tenant = found.tenant;
    request.tenantSettings = found.settings;
    return true;
  }
}
