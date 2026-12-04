import type { Page } from '@playwright/test';
import { t } from '../../support/i18n';
import { expect, test } from '../../support/user-helpers';

// The test user is an admin. These tests show the app as a read-only member
// (rank 3): the stored company and the user response get rank 3. Nothing is
// written, so the rank in the database does not change.

async function asReadOnly(page: Page) {
  await page.context().addInitScript(() => {
    const company = localStorage.getItem('company');
    if (company) {
      localStorage.setItem(
        'company',
        JSON.stringify({ ...JSON.parse(company), rank: 3 })
      );
    }
  });
  await page.route(
    url => /\/api\/v1\/user\/?$/.test(url.pathname),
    async route => {
      if (route.request().method() !== 'GET') {
        return route.continue();
      }
      const response = await route.fetch();
      const body = await response.json();
      body.company = body.company.map((company: object) => ({
        ...company,
        rank: 3
      }));
      await route.fulfill({ response, json: body });
    }
  );
}

test.describe('user - read-only member', () => {
  test.beforeEach(async ({ page }) => {
    await asReadOnly(page);
  });

  test('table write buttons are disabled', async ({ page, dataCy }) => {
    await page.goto('/table/hive');
    await expect(page.locator('.q-table')).toBeAttached();
    await expect(dataCy('btn-table-new')).toBeDisabled();
    await dataCy('btn-table-new').hover();
    await expect(page.getByRole('tooltip')).toHaveText(
      t('readOnlyNotAvailable')
    );

    // Edit, copy and delete need one selected row, otherwise they are
    // disabled anyway.
    await page.locator('tbody > tr').first().locator('.q-checkbox').click();
    await expect(dataCy('btn-table-edit')).toBeDisabled();
    await expect(dataCy('btn-table-copy')).toBeDisabled();

    // Read actions stay: the menu opens, the delete entry is disabled.
    await dataCy('btn-table-dropdown').click();
    await expect(dataCy('btn-table-delete')).toHaveClass(/disabled/);
    await expect(page.getByText(t('printTable'))).toBeVisible();
  });

  test('pages that only write go to the calendar', async ({ page }) => {
    for (const path of ['/new/hive', '/new/quicktool/checkup']) {
      await page.goto(path);
      // The calendar is the start page.
      await expect.poll(() => new URL(page.url()).pathname).toBe('/');
    }
  });

  test('drawer and navbar show write entries disabled', async ({
    page,
    dataCy
  }) => {
    await page.goto('/table/hive');
    await expect(dataCy('route-new-quicktool')).toHaveClass(/disabled/);
    await expect(
      page
        .getByRole('button')
        .filter({ has: page.locator('img[alt="WizBee"]') })
    ).toBeDisabled();
  });
});
