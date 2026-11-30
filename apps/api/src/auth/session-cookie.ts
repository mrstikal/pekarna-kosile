import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config';

export const SESSION_COOKIE_NAME = 'bakery_sid';
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function sessionCookieOptions(config: Pick<AppConfig, 'SESSION_COOKIE_SECURE'>): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.SESSION_COOKIE_SECURE,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  };
}

export function setSessionCookie(res: Response, config: AppConfig, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, sessionCookieOptions(config));
}

export function clearSessionCookie(res: Response, config: AppConfig): void {
  const { maxAge: _maxAge, ...options } = sessionCookieOptions(config);
  res.clearCookie(SESSION_COOKIE_NAME, options);
}
