import { defineConfig, devices } from '@playwright/test';

const FIXED_NOW = '2026-12-01T09:30:00+01:00';
const baseEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, v]) => v !== undefined),
) as Record<string, string>;

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  grepInvert: process.env.SCREENSHOTS === '1' ? undefined : /@screenshots/,
  use: {
    baseURL: 'http://localhost:3100',
    locale: 'cs-CZ',
    timezoneId: 'Europe/Prague',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node --env-file-if-exists=../../.env dist/main.js',
      cwd: '../api',
      url: 'http://localhost:4100/api/health',
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        ...baseEnv,
        API_PORT: '4100',
        DATABASE_URL:
          process.env.DATABASE_URL_E2E ?? 'postgres://bakery:bakery@localhost:54329/bakery_e2e',
        CLOCK_FIXED_NOW: FIXED_NOW,
        JOBS_ENABLED: 'false',
        RATE_LIMIT_ENABLED: 'false',
        DEMO_MODE: process.env.SCREENSHOTS === '1' ? 'true' : 'false',
        MAIL_TRANSPORT: 'outbox',
      },
    },
    {
      command: 'pnpm exec next dev --port 3100',
      url: 'http://localhost:3100/kosile/prihlaseni',
      timeout: 180_000,
      reuseExistingServer: false,
      env: { ...baseEnv, API_PROXY_TARGET: 'http://localhost:4100' },
    },
  ],
});
