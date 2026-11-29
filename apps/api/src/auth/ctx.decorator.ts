import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestContext, RequestWithContext } from './request-context';

export const Ctx = createParamDecorator((_data: unknown, context: ExecutionContext): RequestContext => {
  const request = context.switchToHttp().getRequest<RequestWithContext>();
  return {
    tenant: request.tenant!,
    settings: request.tenantSettings!,
    user: request.user ?? null,
  };
});
