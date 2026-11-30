import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('production plan and day closure', () => {
  test('baker lands on the production plan and keeps a checked task', async ({ page }) => {
    await login(page, 'pekar@kosile.example');
    await expect(page).toHaveURL(/\/kosile\/sprava\/vyroba$/);
    await expect(page.getByRole('heading', { name: 'Výroba' })).toBeVisible();
    await expect(page.getByText('Bílé pečivo – sázka 1').first()).toBeVisible();
    await expect(page.getByText('4:15').first()).toBeVisible();

    const checkbox = page.getByRole('checkbox', { name: /\d+:\d{2} Bílé pečivo – sázka 1/ }).first();
    await checkbox.check();
    await page.reload();
    await expect(
      page.getByRole('checkbox', { name: /\d+:\d{2} Bílé pečivo – sázka 1/ }).first(),
    ).toBeChecked();
  });

  test('owner sets a walk-in override and closes the plan', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/vyroba');
    await page.getByLabel('Datum').fill('2026-12-03');
    await page.getByRole('tab', { name: 'Položky' }).click();

    const row = page.getByRole('row').filter({ hasText: 'Rohlík tukový' }).first();
    await row.getByRole('button', { name: 'Upravit pult' }).click();
    await page.getByLabel('Polední', { exact: true }).fill('50');
    await page.getByRole('button', { name: 'Uložit', exact: true }).click();

    const plannedRow = page
      .getByRole('row')
      .filter({ hasText: 'Rohlík tukový' })
      .filter({ hasText: 'Polední' });
    await expect(plannedRow.getByText('50')).toBeVisible();
    await expect(plannedRow.getByText('upraveno')).toBeVisible();

    await page.getByRole('button', { name: 'Uzavřít plán a připravit objednávku' }).click();
    await page.getByRole('button', { name: 'Uzavřít plán', exact: true }).click();
    await expect(
      page.getByText('Plán uzavřen. Objednávka surovin byla vytvořena.'),
    ).toBeVisible();
  });

  test('staff saves the day closure', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/uzaverka');
    await expect(page.getByRole('heading', { name: 'Uzávěrka dne' })).toBeVisible();

    await page.getByLabel('Rohlík tukový – Zbylo (ks)').fill('12');
    await page.getByRole('button', { name: 'Uložit uzávěrku' }).click();
    await expect(page.getByText('Uzávěrka uložena.')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Rohlík tukový – Zbylo (ks)')).toHaveValue('12');
  });

  test('owner releases the counter protection for today', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/vyroba');
    await page.getByRole('button', { name: 'Dnes', exact: true }).click();
    await page.getByRole('button', { name: 'Uvolnit ochranu pultu' }).click();
    await page.getByRole('button', { name: 'Uvolnit ochranu', exact: true }).click();
    await expect(page.getByText('Ochrana pultu byla uvolněna.')).toBeVisible();
  });
});
