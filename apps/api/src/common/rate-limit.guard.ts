import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { AppError } from './errors';

export const RATE_LIMIT_KEY = 'rate-limit';

export interface RateLimitOptions {
  name: string;
  limit: number;
  clientLimit: number;
  windowSeconds: number;
  identityFields: ('email' | 'phone')[];
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

interface WindowState {
  count: number;
  resetAt: number;
}

interface RateLimitRequest {
  socket?: { remoteAddress?: string };
  params?: { slug?: string };
  body?: { email?: unknown; phone?: unknown };
}

function claimedIdentity(
  request: RateLimitRequest,
  fields: RateLimitOptions['identityFields'],
): string | null {
  const parts: string[] = [];
  for (const field of fields) {
    const value = request.body?.[field];
    if (typeof value !== 'string') {
      continue;
    }
    const normalized = field === 'email' ? value.trim().toLowerCase() : value.replace(/\D/g, '');
    if (normalized.length > 0) {
      parts.push(normalized);
    }
  }
  return parts.length > 0 ? parts.join('|') : null;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, WindowState>();
  private lastSweep = 0;

  constructor(
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private sweep(now: number): void {
    if (this.windows.size < 512 && now - this.lastSweep < 60_000) {
      return;
    }
    for (const [key, state] of this.windows) {
      if (state.resetAt <= now) {
        this.windows.delete(key);
      }
    }
    this.lastSweep = now;
  }

  private consume(key: string, limit: number, options: RateLimitOptions, now: number): boolean {
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + options.windowSeconds * 1000 };
      this.windows.set(key, window);
    }
    window.count += 1;
    return window.count > limit;
  }

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.get<RateLimitOptions>(RATE_LIMIT_KEY, context.getHandler());
    if (!options || !this.config.RATE_LIMIT_ENABLED) {
      return true;
    }
    const request = context.switchToHttp().getRequest<RateLimitRequest>();
    const tenant = request.params?.slug ?? 'unknown';
    const identity = claimedIdentity(request, options.identityFields);
    const subject = identity ?? request.socket?.remoteAddress ?? 'unknown';
    const client = request.socket?.remoteAddress ?? 'unknown';
    const now = Date.now();
    this.sweep(now);
    const identityExceeded = this.consume(
      `${options.name}:${tenant}:identity:${subject}`,
      options.limit,
      options,
      now,
    );
    const clientExceeded = this.consume(
      `${options.name}:${tenant}:client:${client}`,
      options.clientLimit,
      options,
      now,
    );
    if (identityExceeded || clientExceeded) {
      throw AppError.rateLimited();
    }
    return true;
  }
}
