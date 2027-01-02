import process from 'node:process';

import { expect, test } from '../../support/helpers';

const backendURL =
  process.env.PLAYWRIGHT_BACKEND_URL ?? 'http://localhost:8101';

test('register, activate and log in with a passkey', async ({
  page,
  dataCy
}) => {
  const email = 'passkey-register' + Date.now() + '@btree.at';
  const company = 'Passkey Registration Company';
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send(
    'WebAuthn.addVirtualAuthenticator',
    {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true
      }
    }
  );

  try {
    await page.goto('/visitor/register');
    await page.evaluate(() => localStorage.clear());
    await page.locator('[name="company.name"]').fill(company);
    await page.locator('[name=email]').fill(email);
    await expect(page.locator('[name=password]')).toBeVisible();
    await dataCy('input-use-passkey').click();
    await expect(page.locator('[name=password]')).toHaveCount(0);
    await dataCy('terms').click();
    await dataCy('btn-terms').click();

    const firstOptions = page.waitForResponse(
      response =>
        response.url().endsWith('/api/v1/auth/passkey/register/options') &&
        response.request().method() === 'POST'
    );
    await dataCy('btn-register-submit').click();
    expect((await firstOptions).status()).toBe(200);
    await expect(dataCy('passkey-registration-ready')).toBeVisible();
    await expect(dataCy('btn-register-passkey-create')).toBeVisible();

    // Changing account details invalidates options bound to the old details.
    await page.locator('[name="company.name"]').fill('Changed company');
    await expect(dataCy('btn-register-passkey-create')).toHaveCount(0);
    await expect(dataCy('passkey-registration-ready')).toHaveCount(0);
    await page.locator('[name="company.name"]').fill(company);
    const secondOptions = page.waitForResponse(
      response =>
        response.url().endsWith('/api/v1/auth/passkey/register/options') &&
        response.request().method() === 'POST'
    );
    await dataCy('btn-register-submit').click();
    expect((await secondOptions).status()).toBe(200);
    await expect(dataCy('btn-register-passkey-create')).toBeVisible();

    const registeredResponse = page.waitForResponse(
      response =>
        response.url().endsWith('/api/v1/auth/passkey/register') &&
        response.request().method() === 'POST'
    );
    await dataCy('btn-register-passkey-create').click();
    const registered = await registeredResponse;
    expect(registered.status()).toBe(200);
    const body = await registered.json();
    expect(body.email).toBe(email);
    expect(body.activate).toEqual(expect.any(String));

    const session = await page
      .context()
      .request.get(backendURL + '/api/v1/user/');
    expect(session.status()).toBe(401);

    await page.goto('/visitor/activate/' + body.activate);
    await page
      .locator('form')
      .evaluate((form: HTMLFormElement) => form.requestSubmit());
    await expect(page.locator('[name=email]')).toHaveValue(email);

    await page.goto('/visitor/login');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const passkeyLogin = dataCy('btn-login-passkey');
    await expect(passkeyLogin).toBeEnabled();
    await passkeyLogin.click();
    await expect(page.locator('header')).toBeVisible({ timeout: 50000 });
  } finally {
    await cdp.send('WebAuthn.removeVirtualAuthenticator', {
      authenticatorId
    });
    await cdp.send('WebAuthn.disable');
  }
});

test('discards options requested before a form edit', async ({
  page,
  dataCy
}) => {
  let releaseRoute!: () => void;
  const routeGate = new Promise<void>(resolve => {
    releaseRoute = resolve;
  });
  let markRequestStarted!: () => void;
  const requestStarted = new Promise<void>(resolve => {
    markRequestStarted = resolve;
  });
  await page.route('**/api/v1/auth/passkey/register/options', async route => {
    markRequestStarted();
    await routeGate;
    await route.continue();
  });

  await page.goto('/visitor/register');
  await page.evaluate(() => localStorage.clear());
  await page
    .locator('[name="company.name"]')
    .fill('Passkey Registration Company');
  await page
    .locator('[name=email]')
    .fill('passkey-stale-' + Date.now() + '@btree.at');
  await dataCy('input-use-passkey').click();
  await dataCy('terms').click();
  await dataCy('btn-terms').click();

  const optionsResponse = page.waitForResponse(
    response =>
      response.url().endsWith('/api/v1/auth/passkey/register/options') &&
      response.request().method() === 'POST'
  );
  await dataCy('btn-register-submit').click();
  await requestStarted;
  await page.locator('[name="company.name"]').fill('Changed company');
  releaseRoute();
  expect((await optionsResponse).status()).toBe(200);

  await expect(dataCy('btn-register-submit')).toBeEnabled();
  await expect(dataCy('btn-register-passkey-create')).toHaveCount(0);
  await expect(dataCy('passkey-registration-ready')).toHaveCount(0);
});
