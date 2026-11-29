import { z } from 'zod';

const booleanFlag = z.enum(['true', 'false']).transform((value) => value === 'true');

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DATABASE_URL_TEST: z.string().min(1),
  DATABASE_URL_E2E: z.string().min(1),
  API_PORT: z.coerce.number().int().min(1).max(65535),
  SESSION_COOKIE_SECURE: booleanFlag,
  MAIL_TRANSPORT: z.enum(['outbox', 'smtp']),
  MAIL_FROM: z.string().min(1),
  SMTP_HOST: z.string(),
  SMTP_PORT: z.string(),
  SMTP_USER: z.string(),
  SMTP_PASSWORD: z.string(),
  JOBS_ENABLED: booleanFlag,
  DEMO_MODE: booleanFlag,
  RATE_LIMIT_ENABLED: booleanFlag,
  CLOCK_FIXED_NOW: z
    .string()
    .nullable()
    .refine((value) => value === null || !Number.isNaN(Date.parse(value)), {
      message: 'musí být platný ISO čas',
    }),
  API_PROXY_TARGET: z.string().min(1),
});

export type AppConfig = z.infer<typeof EnvSchema>;

export const APP_CONFIG = Symbol('APP_CONFIG');

function env(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined ? fallback : value;
}

export function loadConfig(): AppConfig {
  const clockFixedNow = process.env.CLOCK_FIXED_NOW?.trim() ?? '';
  const raw = {
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL_TEST: env('DATABASE_URL_TEST', 'postgres://bakery:bakery@localhost:54329/bakery_test'),
    DATABASE_URL_E2E: env('DATABASE_URL_E2E', 'postgres://bakery:bakery@localhost:54329/bakery_e2e'),
    API_PORT: env('API_PORT', '4000'),
    SESSION_COOKIE_SECURE: env('SESSION_COOKIE_SECURE', 'false'),
    MAIL_TRANSPORT: env('MAIL_TRANSPORT', 'outbox'),
    MAIL_FROM: env('MAIL_FROM', 'Pekárna Košile <rezervace@kosile.example>'),
    SMTP_HOST: env('SMTP_HOST', ''),
    SMTP_PORT: env('SMTP_PORT', ''),
    SMTP_USER: env('SMTP_USER', ''),
    SMTP_PASSWORD: env('SMTP_PASSWORD', ''),
    JOBS_ENABLED: env('JOBS_ENABLED', 'true'),
    DEMO_MODE: env('DEMO_MODE', 'true'),
    RATE_LIMIT_ENABLED: env('RATE_LIMIT_ENABLED', 'true'),
    CLOCK_FIXED_NOW: clockFixedNow === '' ? null : clockFixedNow,
    API_PROXY_TARGET: env('API_PROXY_TARGET', 'http://localhost:4000'),
  };
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Neplatná konfigurace: ${issues}`);
  }
  return result.data;
}
