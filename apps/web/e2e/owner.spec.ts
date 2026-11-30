import { expect, test } from '@playwright/test';
import { addDays } from '@bakery/domain';
import { login } from './helpers';

interface MetaResponse {
  now: { date: string };
  slots: { id: string; startMinute: number; endMinute: number }[];
}

interface CustomerResponse {
  id: string;
  name: string;
}

interface AvailabilityResponse {
  products: {
    productId: string;
    name: string;
    slots: { slotId: string; available: number }[];
  }[];
}

test.describe('owner dashboard, costing and outbox', () => {
  test('owner sees the dashboard cards', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await expect(page).toHaveURL(/\/kosile\/sprava$/);
    await expect(page.getByText('Dnes', { exact: true })).toBeVisible();
    await expect(page.getByText('Objednávka surovin')).toBeVisible();
    await expect(page.getByText('Sklad pod pojistnou zásobou')).toBeVisible();
  });

  test('pricing table lists products below target', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/naklady');
    await page.getByRole('tab', { name: 'Kalkulace' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Rohlík tukový' })).toBeVisible();
    await expect(page.getByText('Pod cílem').first()).toBeVisible();
  });

  test('simulation shows products affected by a butter price change', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await page.goto('/kosile/sprava/naklady');
    await page.getByRole('tab', { name: 'Simulace' }).click();
    await page.getByLabel('Surovina').selectOption({ label: 'Máslo 82 %' });
    await page.getByLabel('Nová cena balení').fill('1300,00');
    await page.getByRole('button', { name: 'Spočítat' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Croissant máslový' })).toBeVisible();
  });

  test('confirmation e-mail appears in the outbox', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    const meta = (await (await page.request.get('/api/t/kosile/meta')).json()) as MetaResponse;
    const customers = (await (
      await page.request.get('/api/t/kosile/customers?q=Svobodov%C3%A1')
    ).json()) as CustomerResponse[];
    const customer = customers.find((entry) => entry.name === 'Eva Svobodová');
    expect(customer).toBeTruthy();
    const date = addDays(meta.now.date, 1);
    const availability = (await (
      await page.request.get(`/api/t/kosile/availability?date=${date}`)
    ).json()) as AvailabilityResponse;
    const product = availability.products.find((entry) => entry.name === 'Rohlík tukový');
    expect(product).toBeTruthy();
    const openSlot = product?.slots.find((slot) => slot.available >= 1);

    const created = await page.request.post('/api/t/kosile/reservations', {
      data: {
        customerId: customer?.id,
        date,
        slotId: openSlot?.slotId ?? meta.slots[0].id,
        lines: [{ productId: product?.productId, quantity: 1 }],
      },
    });
    expect(created.ok()).toBeTruthy();

    await page.goto('/kosile/sprava/emaily');
    await expect(page.getByText(/Potvrzení rezervace/).first()).toBeVisible();
    await page.getByRole('row').filter({ hasText: 'Potvrzení rezervace' }).first().click();
    await expect(page.locator('dialog').getByText('Platí se při výdeji.', { exact: false })).toBeVisible();
  });
});
