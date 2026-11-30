import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { login } from './helpers';

const OUT = path.resolve(__dirname, '../../../docs/screenshots');

test.describe('demo screenshots', () => {
  test('captures the review screenshots @screenshots', async ({ page }) => {
    test.setTimeout(180_000);
    fs.mkdirSync(OUT, { recursive: true });
    const settle = () => page.waitForTimeout(1200);
    const toTop = () => page.evaluate(() => window.scrollTo(0, 0));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/kosile');
    await expect(page.getByText('Rohlík tukový').first()).toBeVisible();
    await page.getByText('Rohlík tukový').first().scrollIntoViewIfNeeded();
    await settle();
    await page.screenshot({ path: path.join(OUT, '01-katalog-mobil.png') });

    await page.setViewportSize({ width: 1366, height: 900 });
    await login(page, 'majitel@kosile.example');

    await page.goto('/kosile/sprava/rezervace/nova');
    await expect(page.getByRole('heading', { name: 'Nová rezervace' })).toBeVisible();
    await expect(page.getByLabel('Rohlík tukový')).toBeVisible();
    await toTop();
    await settle();
    await page.screenshot({ path: path.join(OUT, '02-nova-rezervace.png'), fullPage: true });

    await page.goto('/kosile/sprava/vydej');
    await expect(page.getByRole('heading', { name: 'Výdej' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /7:00–9:00/ })).toBeVisible();
    await settle();
    await page.screenshot({ path: path.join(OUT, '03-vydej.png'), fullPage: true });

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/kosile/sprava/vyroba');
    await expect(page.getByRole('heading', { name: 'Výroba' })).toBeVisible();
    await expect(page.getByRole('checkbox').first()).toBeVisible();
    await toTop();
    await settle();
    await page.screenshot({
      path: path.join(OUT, '04-vyroba-ukoly-tablet.png'),
      fullPage: true,
    });

    await page.setViewportSize({ width: 1366, height: 900 });
    await page.getByRole('tab', { name: 'Časová osa' }).click();
    await expect(page.getByText('Prostředek')).toBeVisible();
    await toTop();
    await settle();
    await page.screenshot({ path: path.join(OUT, '05-vyroba-casova-osa.png'), fullPage: true });

    await page.goto('/kosile/sprava/objednavky');
    await page.getByRole('link', { name: 'Detail' }).first().click();
    await expect(page.getByRole('heading', { name: /Objednávka na závoz/ })).toBeVisible();
    await settle();
    await page.screenshot({ path: path.join(OUT, '06-objednavka.png'), fullPage: true });

    await page.goto('/kosile/sprava/sklad');
    await expect(page.getByRole('heading', { name: 'Sklad' })).toBeVisible();
    await settle();
    await page.screenshot({ path: path.join(OUT, '07-sklad.png'), fullPage: true });

    await page.goto('/kosile/sprava/naklady');
    await page.getByRole('tab', { name: 'Kalkulace' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Rohlík tukový' })).toBeVisible();
    await settle();
    await page.screenshot({ path: path.join(OUT, '08-kalkulace.png'), fullPage: true });

    await page.goto('/kosile/sprava');
    await expect(page.getByRole('heading', { name: 'Přehled' })).toBeVisible();
    await expect(page.getByText('Rezervace podle kanálu')).toBeVisible();
    await expect(page.getByText('Online', { exact: true })).toBeVisible();
    await settle();
    await page.screenshot({ path: path.join(OUT, '09-prehled.png'), fullPage: true });

    await page.goto('/kosile/sprava/stale-objednavky');
    await expect(page.getByRole('heading', { name: 'Stálé objednávky' })).toBeVisible();
    await expect(page.getByText('Neřešené konflikty')).toBeVisible();
    await settle();
    await page.screenshot({ path: path.join(OUT, '10-stale-objednavky.png'), fullPage: true });
  });
});
