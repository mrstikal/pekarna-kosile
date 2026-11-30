import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { AppError } from '../common/errors';
import type { RequestWithContext } from './request-context';
import { SESSION_COOKIE_NAME, setSessionCookie } from './session-cookie';
import { SessionService } from './session.service';

export const COOKIE_NAME = SESSION_COOKIE_NAME;

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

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
    if (resolved.renewed) {
      setSessionCookie(context.switchToHttp().getResponse<Response>(), this.config, token);
    }
    return true;
  }
}
