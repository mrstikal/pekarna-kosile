import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function login(page: Page, email: string, password = 'Kosile2026!') {
  await page.goto('/kosile/prihlaseni');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Heslo').fill(password);
  await page.getByRole('button', { name: 'Přihlásit se' }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/prihlaseni'));
}

export async function logout(page: Page) {
  await page.getByRole('button', { name: 'Odhlásit' }).click();
  await expect(page.getByRole('link', { name: 'Přihlásit' })).toBeVisible();
}

export function apiAs(page: Page) {
  return page.request;
}
