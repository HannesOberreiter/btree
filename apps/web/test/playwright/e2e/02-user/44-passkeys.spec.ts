import process from 'node:process';

import { expect, test } from '../../support/helpers';

const backendURL =
  process.env.PLAYWRIGHT_BACKEND_URL ?? 'http://localhost:8101';
const apiOrigin = process.env.PLAYWRIGHT_API_ORIGIN ?? 'http://localhost:8001';

test('add, use and delete a passkey with a virtual authenticator', async ({
  page,
  request,
  dataCy
}) => {
  const email = 'passkey' + Date.now() + '@btree.at';
  const password = 'passkey_password';
  const registered = await request.post(backendURL + '/api/v1/auth/register', {
    headers: { origin: apiOrigin },
    data: {
      email,
      password,
      name: 'Passkey Test Company',
      lang: 'en',
      newsletter: false,
      source: '0'
    }
  });
  expect(registered.ok()).toBe(true);
  const registration = await registered.json();
  const confirmed = await request.patch(backendURL + '/api/v1/auth/confirm', {
    headers: { origin: apiOrigin },
    data: { confirm: registration.activate }
  });
  expect(confirmed.ok()).toBe(true);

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
    await page.goto('/visitor/login');
    await page.evaluate(() => localStorage.clear());
    await dataCy('input-login-email').locator('input').fill(email);
    await dataCy('input-login-password').locator('input').fill(password);
    await dataCy('btn-login-submit').click();
    await expect(page.locator('header')).toBeVisible({ timeout: 50000 });

    await page.goto('/setting/profile/passkeys');
    const name = dataCy('input-passkey-name');
    await expect(name).toBeVisible();
    await name.fill('Playwright key');
    const add = dataCy('btn-add-passkey');
    await expect(add).toBeEnabled();
    const addedResponse = page.waitForResponse(
      response =>
        response.url().endsWith('/api/v1/user/passkeys') &&
        response.request().method() === 'POST'
    );
    await add.click();
    expect((await addedResponse).status()).toBe(200);
    await expect(page.getByText('Playwright key')).toBeVisible();

    const loggedOut = await page
      .context()
      .request.get(backendURL + '/api/v1/auth/logout', {
        headers: { origin: apiOrigin }
      });
    expect(loggedOut.ok()).toBe(true);
    await page.goto('/visitor/login');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const passkeyLogin = dataCy('btn-login-passkey');
    await expect(passkeyLogin).toBeEnabled();
    await passkeyLogin.click();
    await expect(page.locator('header')).toBeVisible({ timeout: 50000 });

    await page.goto('/setting/profile/passkeys');
    await expect(page.getByText('Playwright key')).toBeVisible();
    await dataCy('btn-delete-passkey').click();
    await dataCy('btn-confirm-delete-passkey').click();
    await expect(dataCy('no-passkeys')).toBeVisible();

    let registrationPosts = 0;
    page.on('request', request => {
      if (
        request.url().endsWith('/api/v1/user/passkeys') &&
        request.method() === 'POST'
      ) {
        registrationPosts++;
      }
    });
    await page.route('**/api/v1/user/passkeys/options', async route => {
      const response = await route.fetch();
      const body = await response.json();
      body.loginExpiresAt = new Date(Date.now() - 1000).toISOString();
      await route.fulfill({ response, json: body });
    });
    await page.reload();
    const staleAdd = dataCy('btn-add-passkey');
    await expect(staleAdd).toBeEnabled();
    await staleAdd.click();
    await expect(dataCy('passkey-login-required')).toBeVisible();
    expect(registrationPosts).toBe(0);
  } finally {
    await cdp.send('WebAuthn.removeVirtualAuthenticator', {
      authenticatorId
    });
    await cdp.send('WebAuthn.disable');
  }
});
