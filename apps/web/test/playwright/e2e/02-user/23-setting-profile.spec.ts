import process from 'node:process';
import userDemo from '../../fixtures/user_demo.json' with { type: 'json' };
import { expect, test } from '../../support/user-helpers';

test.describe('user - Setting Profile', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('setting/profile');
  });

  test('shows MCP setup and connection management', async ({
    page,
    dataCy
  }) => {
    const connectionsResponse = page.waitForResponse(response =>
      response.url().endsWith('/api/v1/mcp/connections')
    );
    await page.goto('setting/profile/mcp');
    expect((await connectionsResponse).status()).toBe(200);
    await expect(dataCy('mcp-settings')).toBeVisible();
    await expect(dataCy('mcp-server-url')).toHaveValue(/\/v1\/mcp$/);
  });

  test('log out all other sessions', async ({ page, dataCy, playwright }) => {
    const backendURL =
      process.env.PLAYWRIGHT_BACKEND_URL ?? 'http://localhost:8101';
    const apiOrigin =
      process.env.PLAYWRIGHT_API_ORIGIN ?? 'http://localhost:8001';
    const other = await playwright.request.newContext({
      extraHTTPHeaders: { origin: apiOrigin }
    });
    const login = await other.post(`${backendURL}/api/v1/auth/login`, {
      data: { email: userDemo.mail, password: userDemo.password }
    });
    expect(login.ok()).toBe(true);

    await page.goto('setting/profile/session');
    await dataCy('btn-delete-other-sessions').click();
    await expect(dataCy('notification')).toBeVisible();
    await expect(dataCy('btn-delete-other-sessions')).not.toBeAttached();

    const ping = await other.get(`${backendURL}/api/v1/user/session`);
    expect(ping.status()).toBe(401);
    await other.dispose();
  });

  test('save current profile values', async ({ page, dataCy }) => {
    await expect(dataCy('form-user')).toBeAttached();

    const username = page.locator('[name=username]');
    await expect(username).toBeAttached();
    await username.fill(await username.inputValue());

    await page
      .locator('[data-cy="form-user"] ~ .q-btn-group button')
      .first()
      .click();
    await expect(dataCy('notification')).toBeVisible();
    await page.locator('[data-cy="notification"] button').click();
    await expect(dataCy('notification')).not.toBeAttached();
  });
});
