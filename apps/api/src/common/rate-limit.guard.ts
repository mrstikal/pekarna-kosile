import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { AppError } from './errors';

export const RATE_LIMIT_KEY = 'rate-limit';

export interface RateLimitOptions {
  name: string;
  limit: number;
  windowSeconds: number;
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

interface WindowState {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, WindowState>();

  constructor(
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.get<RateLimitOptions>(RATE_LIMIT_KEY, context.getHandler());
    if (!options || !this.config.RATE_LIMIT_ENABLED) {
      return true;
    }
    const request = context.switchToHttp().getRequest<{ ip?: string }>();
    const key = `${options.name}:${request.ip ?? 'unknown'}`;
    const now = Date.now();
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + options.windowSeconds * 1000 };
      this.windows.set(key, window);
    }
    window.count += 1;
    if (window.count > options.limit) {
      throw AppError.rateLimited();
    }
    return true;
  }
}
