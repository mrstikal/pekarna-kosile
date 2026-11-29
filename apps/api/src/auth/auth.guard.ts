import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AppError } from '../common/errors';
import type { RequestWithContext } from './request-context';
import { SessionService } from './session.service';

export const COOKIE_NAME = 'bakery_sid';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const tenant = request.tenant;
    const token = request.cookies?.[COOKIE_NAME];
    if (!tenant || !token) {
      throw AppError.unauthenticated();
    }
    const resolved = await this.sessions.resolve(token, tenant.id);
    if (!resolved) {
      throw AppError.unauthenticated();
    }
    request.user = resolved.user;
    return true;
  }
}
