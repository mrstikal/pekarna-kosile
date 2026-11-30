import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { login } from './helpers';

function productCard(page: Page, name: string) {
  return page.locator('div.rounded-lg').filter({ hasText: name }).first();
}

async function addProduct(page: Page, name: string, quantity: number) {
  const card = productCard(page, name);
  await card.getByLabel(name).fill(String(quantity));
  await card.getByRole('button', { name: 'Přidat do košíku' }).click();
}

test.describe('customer portal', () => {
  test('creates an online reservation and cancels it', async ({ page }) => {
    await login(page, 'zakaznik@kosile.example');
    await page.goto('/kosile');
    await page.getByRole('button', { name: /st 2\. 12\./ }).click();
    await page.getByRole('button', { name: '9:00–11:00', exact: true }).click();

    await addProduct(page, 'Koláč tvarohový', 3);
    await addProduct(page, 'Chléb konzumní kmínový', 1);

    await page.getByRole('link', { name: /Košík/ }).click();
    await page.getByRole('button', { name: 'Odeslat rezervaci' }).click();
    await expect(page.getByText('byla přijata', { exact: false })).toBeVisible();

    await page.getByRole('link', { name: 'Moje rezervace' }).first().click();
    await expect(page.getByText('Potvrzeno').first()).toBeVisible();
    await page.getByRole('button', { name: 'Zrušit' }).first().click();
    await page.getByRole('button', { name: 'Ano, zrušit' }).click();
    await expect(page.getByText('Zrušeno').first()).toBeVisible();
  });

  test('shows why croissants are unavailable on Monday', async ({ page }) => {
    await login(page, 'zakaznik@kosile.example');
    await page.goto('/kosile');
    await page.getByRole('button', { name: /po 7\. 12\./ }).click();
    await expect(page.getByText('připravujeme den předem', { exact: false }).first()).toBeVisible();
  });

  test('keeps an anonymous basket through the login redirect', async ({ page }) => {
    await page.goto('/kosile');
    await page.getByRole('button', { name: /st 2\. 12\./ }).click();
    await page.getByRole('button', { name: '7:00–9:00', exact: true }).click();
    await addProduct(page, 'Rohlík tukový', 5);

    await page.getByRole('link', { name: /Košík/ }).click();
    await page.getByRole('button', { name: 'Odeslat rezervaci' }).click();
    await expect(page).toHaveURL(/\/kosile\/prihlaseni/);

    await page.getByLabel('E-mail').fill('zakaznik2@kosile.example');
    await page.getByLabel('Heslo').fill('Kosile2026!');
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page).toHaveURL(/\/kosile\/kosik$/);
    await expect(page.getByText('Rohlík tukový').first()).toBeVisible();

    await page.getByRole('button', { name: 'Odeslat rezervaci' }).click();
    await expect(page.getByText('byla přijata', { exact: false })).toBeVisible();
  });

  test('limits the online line quantity to 30 pieces', async ({ page }) => {
    await login(page, 'zakaznik@kosile.example');
    await page.goto('/kosile');
    await page.getByRole('button', { name: /st 2\. 12\./ }).click();
    await page.getByRole('button', { name: '7:00–9:00', exact: true }).click();
    const input = productCard(page, 'Rohlík tukový').getByLabel('Rohlík tukový');
    await input.fill('40');
    await expect(input).toHaveValue('30');
  });

  test('enforces the line limit across repeated additions', async ({ page }) => {
    await login(page, 'zakaznik@kosile.example');
    await page.goto('/kosile');
    await page.getByRole('button', { name: /st 2\. 12\./ }).click();
    await page.getByRole('button', { name: '7:00–9:00', exact: true }).click();
    await addProduct(page, 'Rohlík tukový', 20);
    await addProduct(page, 'Rohlík tukový', 20);
    await expect(page.getByText('nejvýše 30 ks jednoho výrobku', { exact: false })).toBeVisible();
  });

  test('enforces the total basket limit across products', async ({ page }) => {
    await login(page, 'zakaznik@kosile.example');
    await page.goto('/kosile');
    await page.getByRole('button', { name: /st 2\. 12\./ }).click();
    await page.getByRole('button', { name: '7:00–9:00', exact: true }).click();
    await addProduct(page, 'Rohlík tukový', 30);
    await addProduct(page, 'Chléb konzumní kmínový', 30);
    await addProduct(page, 'Rohlík sezamový', 1);
    await expect(page.getByText('nejvýše 60 ks celkem', { exact: false })).toBeVisible();
  });

  test('renders the reservation rules', async ({ page }) => {
    await page.goto('/kosile/pravidla');
    await expect(page.getByText('16:00', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Platí se při výdeji.')).toBeVisible();
  });
});
