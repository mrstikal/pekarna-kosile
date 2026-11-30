import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('operations settings and standing orders', () => {
  test('owner adds and removes a calendar exception', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/provoz');
    await page.getByRole('tab', { name: 'Kalendář' }).click();
    await page.getByLabel('Datum').fill('2026-12-10');
    await page.getByLabel('Poznámka').fill('Sanitární den');
    await page.getByRole('button', { name: 'Uložit výjimku' }).click();
    await expect(page.getByText('Výjimka – Sanitární den')).toBeVisible();

    await page.goto('/kosile');
    await expect(page.getByRole('button', { name: 'čt 3. 12.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'čt 10. 12.' })).toHaveCount(0);

    await page.goto('/kosile/sprava/provoz');
    await page.getByRole('tab', { name: 'Kalendář' }).click();
    const row = page.getByRole('row').filter({ hasText: 'Sanitární den' });
    await row.getByRole('button', { name: 'Odebrat' }).click();
    await expect(page.getByText('Výjimka odebrána.')).toBeVisible();
  });

  test('owner changes the plan cutoff and the rules reflect it', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/provoz');
    await page.getByRole('tab', { name: 'Nastavení' }).click();
    await page.getByLabel('Uzávěrka plánu').fill('15:30');
    await page.getByRole('button', { name: 'Uložit nastavení' }).click();
    await expect(page.getByText('Nastavení uloženo.')).toBeVisible();

    await page.goto('/kosile/pravidla');
    await expect(page.getByText(/15:30/)).toBeVisible();

    await page.goto('/kosile/sprava/provoz');
    await page.getByLabel('Uzávěrka plánu').fill('16:00');
    await page.getByRole('button', { name: 'Uložit nastavení' }).click();
    await expect(page.getByText('Nastavení uloženo.')).toBeVisible();
  });

  test('staff creates a standing order and resolves its conflict', async ({ page }) => {
    await login(page, 'prodavacka@kosile.example');
    await page.goto('/kosile/sprava/stale-objednavky');
    await page.getByRole('button', { name: 'Nová stálá objednávka' }).click();

    await page.getByLabel('Telefon nebo jméno').fill('Martin Dvořák');
    await page.getByRole('button', { name: /Martin Dvořák/ }).click();
    await page.getByLabel('Výdejní okno').selectOption({ label: '7:00–9:00' });
    await page.getByLabel('Po', { exact: true }).check();
    await page.getByLabel('St', { exact: true }).check();
    await page.getByLabel('Výrobek').selectOption({ label: 'Croissant máslový' });
    await page.getByLabel('Množství').fill('2');
    await page.getByRole('button', { name: 'Uložit stálou objednávku' }).click();
    await expect(page.getByText('Stálá objednávka uložena.')).toBeVisible();

    const conflict = page
      .getByRole('row')
      .filter({ hasText: 'po 7. 12.' })
      .filter({ hasText: 'Croissant máslový' });
    await expect(conflict).toBeVisible();
    await conflict.getByRole('button', { name: 'Vyřešeno' }).click();
    await expect(
      page.getByRole('row').filter({ hasText: 'po 7. 12.' }).filter({ hasText: 'Croissant máslový' }),
    ).toHaveCount(0);
  });
});
