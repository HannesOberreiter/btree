import process from 'node:process';
import userNew from '../../fixtures/user_new.json' with { type: 'json' };
import { expect, test } from '../../support/helpers';

const backendURL =
  process.env.PLAYWRIGHT_BACKEND_URL ?? 'http://localhost:8101';
const apiOrigin = process.env.PLAYWRIGHT_API_ORIGIN ?? 'http://localhost:8001';

test.describe('visitor - Password reset', () => {
  test.describe.configure({ mode: 'serial' });

  let token: string;
  let mail: string;

  test.beforeEach(async ({ page }) => {
    await page.goto('/visitor/recover');
    await page.evaluate(() => localStorage.clear());
  });

  test('recover - Assert form', async ({ page, request }) => {
    // Use an own account: the reset sets a new password, and the other tests
    // log in with the password of the demo account.
    mail = `reset${Date.now()}@btree.at`;
    const register = await request.post(`${backendURL}/api/v1/auth/register`, {
      headers: { origin: apiOrigin },
      data: {
        email: mail,
        password: userNew.password,
        name: userNew.company,
        lang: 'en',
        newsletter: false,
        source: '0'
      }
    });
    expect(register.ok()).toBe(true);

    await expect(page.locator('form')).toBeAttached();

    await page.locator('[name=email]').fill('noEmail');
    await expect(page.locator('[role=alert]').first()).toBeVisible();

    await page.locator('[name=email]').clear();
    await page.locator('[name=email]').fill(mail);

    const responsePromise = page.waitForResponse(
      r =>
        r.url().includes('/api/v1/auth/reset') &&
        r.request().method() === 'POST'
    );
    await page
      .locator('form')
      .evaluate((f: HTMLFormElement) => f.requestSubmit());
    const response = await responsePromise;
    const body = await response.json();

    expect(body).not.toBeNull();
    expect(body.token).not.toBeNull();
    token = body.token;
  });

  test('reset - Assert Form', async ({ page, dataCy, addDemoPassword }) => {
    await page.goto(`/visitor/reset/${token}`);
    await expect(page.locator('form')).toBeAttached();
    await expect(page.locator('[name=resetKey]')).toHaveValue(token);

    await page.locator('[name=password]').fill('shor');
    await expect(page.locator('[role=alert]').first()).toBeVisible();

    await page.locator('[name=password]').clear();
    await page.locator('[name=password]').fill('firstPassword');
    await page.locator('[name=confirmPassword]').clear();
    await page.locator('[name=confirmPassword]').fill('secondPassword');
    await expect(page.locator('[role=alert]').first()).toBeVisible();

    // The new password needs at least 8 characters.
    await addDemoPassword(true);

    const responsePromise = page.waitForResponse(
      r =>
        r.url().includes('/api/v1/auth/reset') &&
        r.request().method() === 'PATCH'
    );
    await page
      .locator('form')
      .evaluate((f: HTMLFormElement) => f.requestSubmit());
    const response = await responsePromise;
    const body = await response.json();

    expect(body.email).not.toBeNull();
    expect(body.email).toBe(mail);

    await expect(dataCy('notification')).toBeVisible();
  });
});
