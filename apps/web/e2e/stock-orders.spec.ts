import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('stock and purchase orders', () => {
  test('owner closes a plan, edits and sends the purchase order', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/vyroba');
    await page.getByLabel('Datum').fill('2026-12-04');
    await page.getByRole('button', { name: 'Uzavřít plán a připravit objednávku' }).click();
    await page.getByRole('button', { name: 'Uzavřít plán', exact: true }).click();
    await expect(
      page.getByText('Plán uzavřen. Objednávka surovin byla vytvořena.'),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Zobrazit objednávku' }).click();
    await expect(page.getByText('Návrh', { exact: true })).toBeVisible();

    const total = page.getByTestId('order-total');
    const before = (await total.textContent()) ?? '';
    await page.getByRole('button', { name: 'Přidat' }).first().click();
    await page.getByRole('button', { name: 'Uložit změny' }).click();
    await expect(page.getByText('Změny uloženy.')).toBeVisible();
    await expect(total).not.toHaveText(before);

    await page.getByRole('button', { name: 'Odeslat dodavateli' }).click();
    await expect(page.locator('pre')).toBeVisible();
    await page.getByRole('button', { name: 'Odeslat', exact: true }).click();
    await expect(page.getByText('Odesláno', { exact: true })).toBeVisible();
  });

  test('baker receives the order and the receipt appears in stock movements', async ({ page }) => {
    await login(page, 'pekar@kosile.example');
    await page.goto('/kosile/sprava/objednavky');
    const row = page.getByRole('row').filter({ hasText: '4. 12. 2026' });
    await row.getByRole('link', { name: 'Detail' }).click();
    await page.getByRole('button', { name: 'Příjem závozu' }).click();
    await page.getByRole('button', { name: 'Potvrdit příjem' }).click();
    await expect(page.getByText('Přijato', { exact: true })).toBeVisible();

    await page.goto('/kosile/sprava/sklad');
    await page.getByRole('tab', { name: 'Pohyby' }).click();
    await expect(page.getByText('Příjem', { exact: true }).first()).toBeVisible();
  });

  test('baker does an inventory count and sees the safety warning', async ({ page }) => {
    await login(page, 'pekar@kosile.example');
    await page.goto('/kosile/sprava/sklad');
    const row = page.getByRole('row').filter({ hasText: 'Mák modrý mletý' });
    await row.getByRole('button', { name: 'Inventura' }).click();
    await page.getByLabel('Napočítaný stav (g)').fill('1000');
    await page.getByRole('button', { name: 'Uložit inventuru' }).click();
    await expect(page.getByText('Inventura uložena.')).toBeVisible();

    const updated = page.getByRole('row').filter({ hasText: 'Mák modrý mletý' });
    await expect(updated.getByText('1 kg', { exact: true })).toBeVisible();
    await expect(updated.getByText('Pod pojistnou zásobou')).toBeVisible();
  });

  test('owner downloads the order CSV', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    const list = await page.request.get('/api/t/kosile/purchase-orders');
    expect(list.ok()).toBeTruthy();
    const orders = (await list.json()) as { id: string; deliveryDate: string }[];
    const order = orders.find((entry) => entry.deliveryDate === '2026-12-04');
    expect(order).toBeTruthy();
    const csv = await page.request.get(`/api/t/kosile/purchase-orders/${order?.id}/csv`);
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type'] ?? '').toContain('text/csv');
  });
});
