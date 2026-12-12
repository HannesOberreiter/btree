import { expect, test } from '../../support/helpers';

test.describe('visitor - Demo', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/visitor/login');
    await page.evaluate(() => localStorage.clear());
  });

  test('starts a read-only demo session from the login page', async ({
    page,
    dataCy
  }) => {
    await dataCy('btn-login-demo').click();
    await expect(page).toHaveURL(/\/visitor\/demo$/);
    await expect(dataCy('demo-captcha')).toBeAttached();

    // The widget solves the proof of work in a web worker after the load.
    const start = dataCy('btn-demo-start');
    await expect(start).toBeEnabled({ timeout: 60_000 });

    const responsePromise = page.waitForResponse(
      r =>
        r.url().includes('/api/v1/auth/demo') && r.request().method() === 'POST'
    );
    await start.click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect((await response.json()).data.demo).toBe(true);

    await expect(page).not.toHaveURL(/\/visitor\//);
    const user = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('user') ?? '{}')
    );
    expect(user.demo).toBe(true);

    // The demo account cannot log in to the forum.
    const forum = dataCy('route - external - forum');
    await expect(forum).toHaveClass(/disabled/);
    await expect(forum).not.toHaveAttribute('href');
  });
});
