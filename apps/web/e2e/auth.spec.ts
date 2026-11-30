import { expect, test } from '@playwright/test';
import { login, logout } from './helpers';

test.describe('authentication and public catalog', () => {
  test('redirects an unauthenticated visitor from the admin area to login', async ({ page }) => {
    await page.goto('/kosile/sprava');
    await expect(page).toHaveURL(/\/kosile\/prihlaseni/);
  });

  test('logs the owner in and shows the admin welcome page', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await expect(page).toHaveURL(/\/kosile\/sprava$/);
    await expect(page.getByText('Karel Košťál', { exact: false }).first()).toBeVisible();
  });

  test('shows the API message for a wrong password', async ({ page }) => {
    await page.goto('/kosile/prihlaseni');
    await page.getByLabel('E-mail').fill('majitel@kosile.example');
    await page.getByLabel('Heslo').fill('spatne-heslo');
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page.getByText('Nesprávný e-mail nebo heslo.')).toBeVisible();
  });

  test('ignores an external next target for a customer login', async ({ page }) => {
    await page.goto('/kosile/prihlaseni?next=https%3A%2F%2Fevil.example');
    await page.getByLabel('E-mail').fill('zakaznik@kosile.example');
    await page.getByLabel('Heslo').fill('Kosile2026!');
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page).toHaveURL(/\/kosile$/);
  });

  test('ignores an encoded backslash next target for a customer login', async ({ page }) => {
    await page.goto('/kosile/prihlaseni?next=%2F%5Cevil.example');
    await page.getByLabel('E-mail').fill('zakaznik@kosile.example');
    await page.getByLabel('Heslo').fill('Kosile2026!');
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page).toHaveURL(/\/kosile$/);
  });

  test('ignores a same-origin next target with a double-slash path', async ({ page }) => {
    await page.goto('/kosile/prihlaseni');
    const origin = new URL(page.url()).origin;
    await page.goto(`/kosile/prihlaseni?next=${encodeURIComponent(`${origin}//evil.example`)}`);
    await page.getByLabel('E-mail').fill('zakaznik@kosile.example');
    await page.getByLabel('Heslo').fill('Kosile2026!');
    await page.getByRole('button', { name: 'Přihlásit se' }).click();
    await expect(page).toHaveURL(/\/kosile$/);
  });

  test('registers a new customer and logs them in', async ({ page }) => {
    await page.goto('/kosile/registrace');
    await page.getByLabel('Jméno a příjmení').fill('Lenka Testová');
    await page.getByLabel('E-mail').fill('lenka.testova@example.com');
    await page.getByLabel('Telefon').fill('777 123 001');
    await page.getByLabel('Heslo').fill('Test1234!');
    await page.getByLabel('Souhlasím se zpracováním osobních údajů').check();
    await page.getByRole('button', { name: 'Zaregistrovat se' }).click();
    await expect(page).toHaveURL(/\/kosile$/);
    await expect(page.getByRole('button', { name: 'Odhlásit' })).toBeVisible();
  });

  test('offers registration from the header and returns to the basket after registering', async ({ page }) => {
    await page.goto('/kosile');
    await page.getByRole('link', { name: 'Registrace', exact: true }).click();
    await expect(page).toHaveURL(/\/kosile\/registrace$/);
    await expect(page.getByRole('heading', { name: 'Registrace' })).toBeVisible();

    await page.goto(`/kosile/prihlaseni?next=${encodeURIComponent('/kosile/kosik')}`);
    await page.getByRole('link', { name: 'Zaregistrujte se' }).click();
    await expect(page).toHaveURL(/\/kosile\/registrace\?next=%2Fkosile%2Fkosik$/);
    await page.getByLabel('Jméno a příjmení').fill('Petra Košíková');
    await page.getByLabel('E-mail').fill('petra.kosikova@example.com');
    await page.getByLabel('Telefon').fill('777 123 002');
    await page.getByLabel('Heslo').fill('Test1234!');
    await page.getByLabel('Souhlasím se zpracováním osobních údajů').check();
    await page.getByRole('button', { name: 'Zaregistrovat se' }).click();
    await expect(page).toHaveURL(/\/kosile\/kosik$/);
  });

  test('shows the pending-link message for an existing customer phone', async ({ page }) => {
    await page.goto('/kosile/registrace');
    await page.getByLabel('Jméno a příjmení').fill('Jana Čekající');
    await page.getByLabel('E-mail').fill('jana.cekajici@example.com');
    await page.getByLabel('Telefon').fill('601 100 104');
    await page.getByLabel('Heslo').fill('Test1234!');
    await page.getByLabel('Souhlasím se zpracováním osobních údajů').check();
    await page.getByRole('button', { name: 'Zaregistrovat se' }).click();
    await expect(page.getByText('čeká na potvrzení', { exact: false })).toBeVisible();
  });

  test('lists a public product with its price', async ({ page }) => {
    await page.goto('/kosile');
    await expect(page.getByText('Rohlík tukový', { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/5,90/).first()).toBeVisible();
  });

  test('logs out and shows the login link', async ({ page }) => {
    await login(page, 'majitel@kosile.example');
    await logout(page);
    await expect(page.getByRole('link', { name: 'Přihlásit' })).toBeVisible();
  });
});
