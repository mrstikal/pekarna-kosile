import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('employee management by the owner', () => {
  test('owner adds, edits and removes an employee', async ({ page, browser }) => {
    await login(page, 'majitel@kosile.example');
    await page.getByRole('link', { name: 'Zaměstnanci' }).first().click();
    await expect(page.getByRole('heading', { name: 'Zaměstnanci' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Jana Malá' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Karel Košťál' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Přidat zaměstnance' }).click();
    const dialog = page.locator('dialog');
    await dialog.getByLabel('Jméno a příjmení').fill('Test Pekařka');
    await dialog.getByLabel('E-mail (přihlašovací)').fill('test.pekarka@kosile.example');
    await dialog.getByLabel('Role').selectOption({ label: 'Pekař(ka)' });
    await dialog.getByLabel('Heslo').fill('Pekarka2026');
    await dialog.getByRole('button', { name: 'Přidat zaměstnance' }).click();
    const row = page.getByRole('row').filter({ hasText: 'Test Pekařka' });
    await expect(row).toContainText('Pekař(ka)');

    const bakerContext = await browser.newContext();
    const baker = await bakerContext.newPage();
    await login(baker, 'test.pekarka@kosile.example', 'Pekarka2026');
    await expect(baker).toHaveURL(/\/kosile\/sprava\/vyroba$/);
    await bakerContext.close();

    await row.getByRole('button', { name: /Upravit/ }).click();
    await dialog.getByLabel('Role').selectOption({ label: 'Prodavač(ka)' });
    await dialog.getByRole('button', { name: 'Uložit' }).click();
    await expect(row).toContainText('Prodavač(ka)');

    const staffContext = await browser.newContext();
    const staff = await staffContext.newPage();
    await login(staff, 'test.pekarka@kosile.example', 'Pekarka2026');
    await expect(staff).toHaveURL(/\/kosile\/sprava\/vydej$/);
    await staffContext.close();

    await row.getByRole('button', { name: /Smazat/ }).click();
    await dialog.getByRole('button', { name: 'Smazat' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Test Pekařka' })).toHaveCount(0);

    const removedContext = await browser.newContext();
    const removed = await removedContext.newPage();
    await removed.goto('/kosile/prihlaseni');
    await removed.getByLabel('E-mail').fill('test.pekarka@kosile.example');
    await removed.getByLabel('Heslo').fill('Pekarka2026');
    await removed.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(removed.getByText('Nesprávný e-mail nebo heslo.')).toBeVisible();
    await removedContext.close();
  });

  test('shows the logout button right under the user name in the sidebar', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    const sidebar = page.locator('aside');
    const name = sidebar.getByText('Karel Košťál', { exact: false });
    const logout = sidebar.getByRole('button', { name: 'Odhlásit' });
    const firstNav = sidebar.getByRole('link').first();
    const [nameBox, logoutBox, navBox] = await Promise.all([name.boundingBox(), logout.boundingBox(), firstNav.boundingBox()]);
    expect(logoutBox!.y).toBeGreaterThan(nameBox!.y);
    expect(logoutBox!.y).toBeLessThan(navBox!.y);
  });
});
