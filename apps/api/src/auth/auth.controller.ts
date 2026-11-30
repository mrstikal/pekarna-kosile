import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { LoginInput, MeDto, RegisterInput } from '@bakery/contracts';
import type { Request, Response } from 'express';
import { APP_CONFIG } from '../config';
import type { AppConfig } from '../config';
import { RateLimit, RateLimitGuard } from '../common/rate-limit.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TenantGuard } from '../tenancy/tenant.guard';
import { AuthGuard, COOKIE_NAME } from './auth.guard';
import { AuthService } from './auth.service';
import type { RequestContext, RequestWithContext, UserRow } from './request-context';
import { Ctx } from './ctx.decorator';
import { SessionService } from './session.service';

const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

@Controller('t/:slug/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private cookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.config.SESSION_COOKIE_SECURE,
      path: '/',
      maxAge: SESSION_MAX_AGE_MS,
    };
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(TenantGuard, RateLimitGuard)
  @RateLimit({ name: 'login', limit: 10, clientLimit: 300, windowSeconds: 60, identityFields: ['email'] })
  async login(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(LoginInput)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    const result = await this.auth.login(ctx.tenant, body);
    res.cookie(COOKIE_NAME, result.token, this.cookieOptions());
    return result.me;
  }

  @Post('register')
  @UseGuards(TenantGuard, RateLimitGuard)
  @RateLimit({ name: 'register', limit: 5, clientLimit: 100, windowSeconds: 60, identityFields: ['email'] })
  async register(
    @Ctx() ctx: RequestContext,
    @Body(new ZodValidationPipe(RegisterInput)) body: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MeDto> {
    const result = await this.auth.register(ctx.tenant, body);
    res.cookie(COOKIE_NAME, result.token, this.cookieOptions());
    return result.me;
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(TenantGuard, AuthGuard)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = (req as RequestWithContext & Request).cookies?.[COOKIE_NAME];
    if (token) {
      await this.sessions.revoke(token);
    }
    const { maxAge, ...options } = this.cookieOptions();
    res.clearCookie(COOKIE_NAME, options);
  }

  @Get('me')
  @UseGuards(TenantGuard, AuthGuard)
  async me(@Ctx() ctx: RequestContext): Promise<MeDto> {
    return this.auth.toMeDto(ctx.tenant.id, ctx.user as UserRow);
  }
}
