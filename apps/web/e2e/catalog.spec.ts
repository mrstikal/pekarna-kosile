import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('catalog administration', () => {
  test('owner changes an ingredient price', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/katalog');
    await expect(page.getByRole('heading', { name: 'Suroviny' })).toBeVisible();

    const row = page.getByRole('row').filter({ hasText: 'Máslo 82 %' });
    await row.getByRole('button', { name: 'Změnit cenu' }).click();
    await page.getByLabel('Nová cena balení').fill('1150,00');
    await page.getByRole('button', { name: 'Uložit cenu' }).click();
    await expect(page.getByText('Cena byla změněna.')).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Máslo 82 %' })).toContainText(
      '1 150,00 Kč',
    );
  });

  test('owner creates a new ingredient', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/katalog/suroviny');
    await page.getByRole('button', { name: 'Nová surovina' }).click();
    await page.getByLabel('Kód').fill('TEST_MOUKA');
    await page.getByLabel('Název').fill('Testovací mouka');
    await page.getByLabel('Velikost balení').fill('25000');
    await page.getByLabel('Cena balení (Kč)').fill('300,00');
    await page.getByLabel('1. Obiloviny obsahující lepek').check();
    await page.getByRole('button', { name: 'Uložit surovinu' }).click();
    await expect(page.getByText('Surovina uložena.')).toBeVisible();
    await expect(
      page.getByRole('row').filter({ hasText: 'Testovací mouka' }),
    ).toBeVisible();
  });

  test('owner edits a product description', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/katalog/vyrobky');
    const row = page.getByRole('row').filter({ hasText: 'Loupák' });
    await row.getByRole('link', { name: 'Upravit' }).click();
    await expect(page.getByRole('heading', { name: /Výrobek – Loupák/ })).toBeVisible();

    await page.getByLabel('Popis').fill('Test popisu');
    await page.getByRole('button', { name: 'Uložit výrobek' }).click();
    await expect(page.getByText('Uloženo.', { exact: true })).toBeVisible();
    await expect(page.getByText('1, 3, 7')).toBeVisible();
  });

  test('owner sees the recipe lines of an intermediate', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/katalog/polotovary');
    const row = page.getByRole('row').filter({ hasText: 'Těsto bílé (rohlíkové)' });
    await row.getByRole('link', { name: 'Upravit' }).click();
    await expect(
      page.getByRole('heading', { name: /Polotovar – Těsto bílé \(rohlíkové\)/ }),
    ).toBeVisible();
    await expect(
      page.locator('select[aria-label="Složka"]').first(),
    ).toContainText('Mouka pšeničná hladká světlá T530');
  });
});
