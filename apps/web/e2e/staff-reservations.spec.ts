import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('staff reservations', () => {
  test('redirects STAFF from the admin overview to pickup', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await expect(page).toHaveURL(/\/kosile\/sprava\/vydej$/);
  });

  test('creates a phone reservation for an existing customer', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/rezervace/nova');
    await expect(page.getByRole('heading', { name: 'Nová rezervace' })).toBeVisible();

    await page.getByLabel('Telefon nebo jméno').fill('Svobodová');
    await page.getByRole('button', { name: /Eva Svobodová/ }).click();
    await page.getByRole('button', { name: /st 2\. 12\./ }).click();
    await page.getByRole('button', { name: '7:00–9:00', exact: true }).click();
    await page.getByLabel('Rohlík tukový').fill('10');
    await page.getByRole('button', { name: 'Uložit rezervaci' }).click();
    await expect(page.getByText('Rezervace č.', { exact: false })).toBeVisible();
  });

  test('creates a customer inline and a reservation for today', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/rezervace/nova');

    await page.getByLabel('Telefon nebo jméno').fill('777 888 999');
    await page.getByRole('button', { name: 'Nový zákazník' }).click();
    await page.getByLabel('Jméno a příjmení').fill('Test Zákazník');
    await page.getByRole('button', { name: 'Uložit zákazníka' }).click();
    await expect(page.getByText('Test Zákazník').first()).toBeVisible();

    await page.getByRole('button', { name: '11:00–13:00', exact: true }).click();
    await page.getByLabel('Houska').fill('4');
    await page.getByRole('button', { name: 'Uložit rezervaci' }).click();
    await expect(page.getByText('Rezervace č.', { exact: false })).toBeVisible();
  });

  test('marks the reservation as picked up on the pickup page', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/vydej');
    await page.getByRole('tab', { name: /11:00–13:00/ }).click();
    const card = page.locator('div.rounded-lg').filter({ hasText: 'Test Zákazník' }).first();
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Vydáno' }).click();
    await expect(card.getByText('Vydáno', { exact: true })).toBeVisible();
  });

  test('approves a link request from the customers page', async ({ page, browser }) => {
    const context = await browser.newContext();
    const visitor = await context.newPage();
    await visitor.goto('/kosile/registrace');
    await visitor.getByLabel('Jméno a příjmení').fill('Bistro Test');
    await visitor.getByLabel('E-mail').fill('bistro.test@example.com');
    await visitor.getByLabel('Telefon').fill('601 100 103');
    await visitor.getByLabel('Heslo').fill('Test1234!');
    await visitor.getByLabel('Souhlasím se zpracováním osobních údajů').check();
    await visitor.getByRole('button', { name: 'Zaregistrovat se' }).click();
    await expect(visitor.getByText('čeká na potvrzení', { exact: false })).toBeVisible();
    await context.close();

    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/zakaznici');
    await page.getByRole('tab', { name: 'Žádosti o spárování' }).click();
    const row = page.getByRole('row').filter({ hasText: 'Bistro Test' });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Spárovat' }).click();
    await expect(page.getByText('Bistro U Kostela')).toHaveCount(0);
  });

  test('opens the reservation detail from the list by click and by keyboard', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/rezervace');
    const row = page.getByRole('row').filter({ hasText: 'Eva Svobodová' }).first();
    await row.click();
    const dialog = page.locator('dialog');
    await expect(dialog.getByRole('heading', { name: /Rezervace č\. \d+/ })).toBeVisible();
    await expect(dialog.getByText('Historie')).toBeVisible();
    await dialog.getByRole('button', { name: 'Zavřít' }).click();
    await expect(dialog).toHaveCount(0);
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('dialog').getByRole('heading', { name: /Rezervace č\. \d+/ })).toBeVisible();
  });

  test('opens the customer detail from the customer list', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/zakaznici');
    await page.getByRole('row').filter({ hasText: 'Eva Svobodová' }).first().click();
    await expect(page.locator('dialog').getByRole('heading', { name: 'Eva Svobodová' })).toBeVisible();
  });

  test('renders the print page for today', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/vydej/tisk?date=2026-12-01');
    await expect(page.getByText('Výdej rezervací', { exact: false }).first()).toBeVisible();
  });
});
