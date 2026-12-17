import type { APIRequestContext, Page } from '@playwright/test';
import { t } from '../../support/i18n';
import { expect, test } from '../../support/user-helpers';

const backendURL =
  process.env.PLAYWRIGHT_BACKEND_URL ?? 'http://localhost:8101';

function headers(page: Page) {
  return { origin: new URL(page.url()).origin };
}

async function createTag(
  page: Page,
  request: APIRequestContext,
  name: string,
  types: string[]
) {
  const response = await request.post(`${backendURL}/api/v1/tag`, {
    headers: headers(page),
    data: { name, types, color: '#ffcc00' }
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { id: number }).id;
}

async function firstApiaryId(page: Page, request: APIRequestContext) {
  const response = await request.get(`${backendURL}/api/v1/apiary`, {
    headers: headers(page),
    params: { limit: 1, modus: true }
  });
  expect(response.ok()).toBe(true);
  const [apiary] = ((await response.json()) as { results: { id: number }[] })
    .results;
  expect(apiary).toBeDefined();
  return apiary!.id;
}

async function deleteTag(page: Page, request: APIRequestContext, id: number) {
  if (id > 0) {
    await request.patch(`${backendURL}/api/v1/tag/batchDelete`, {
      headers: headers(page),
      data: { ids: [id] }
    });
  }
}

test.describe('user - Tags', () => {
  test('manage tags in the settings', async ({
    page,
    dataCy,
    tableEditRow,
    tableDeleteRow
  }) => {
    await page.goto('/setting/tag');
    await expect(dataCy('table-tag')).toBeAttached();

    const name = `tag${Date.now()}`;
    await dataCy('btn-table-new').click();
    await expect(dataCy('form-tag')).toBeAttached();
    await page.locator('[name=tag]').fill(name);
    await expect(dataCy('btn-form-save')).toContainText('(1)');
    await dataCy('btn-form-save').click();
    await expect(dataCy('form-tag')).not.toBeAttached();

    const row = page.locator('tbody > tr').filter({ hasText: name });
    await expect(row).toHaveCount(1);
    // A new tag applies to all record types.
    await expect(row).toContainText(t('hive', 2));
    await expect(row).toContainText(t('checkup', 2));

    await tableEditRow('form-tag', name);
    await tableDeleteRow(name);
  });

  test('a tag needs a record type', async ({ page, dataCy }) => {
    await page.goto('/setting/tag');
    await dataCy('btn-table-new').click();
    await expect(dataCy('form-tag')).toBeAttached();
    await page.locator('[name=tag]').fill(`tag${Date.now()}`);
    // Remove all preselected types. data-cy is on the input of the select.
    const types = page
      .locator('.q-field')
      .filter({ has: dataCy('input-tag-types') });
    while ((await types.locator('.q-chip__icon--remove').count()) > 0) {
      await types.locator('.q-chip__icon--remove').first().click();
    }
    await dataCy('btn-form-save').click();
    await expect(dataCy('form-tag')).toBeAttached();
    await expect(types).toHaveClass(/q-field--error/);
  });

  test('tag a hive and filter the hive table', async ({
    page,
    dataCy,
    request,
    tableDeleteRow
  }) => {
    // Show the tags column, which is hidden by default.
    await page.addInitScript(() => {
      localStorage.setItem(
        'table-visible-hive',
        JSON.stringify(['apiary_name', 'tags'])
      );
    });
    await page.goto('/table/hive');
    await expect(page.locator('.q-table')).toBeAttached();
    const tagName = `tag${Date.now()}`;
    const tagId = await createTag(page, request, tagName, ['hive']);

    try {
      const hiveName = `hive${Date.now()}`;
      await dataCy('btn-table-new').click();
      await expect(dataCy('form-hive')).toBeAttached();
      await page.locator('[name=hive]').fill(hiveName);
      await dataCy('input-tags').click();
      await dataCy(`tag-option-${tagId}`).click();
      await page.keyboard.press('Escape');
      await expect(dataCy('input-tags')).toHaveValue(tagName);
      await dataCy('btn-form-save').click();
      await expect(dataCy('form-hive')).not.toBeAttached();

      await dataCy('input-table-search').fill(hiveName);
      const row = page.locator('tbody > tr').filter({ hasText: hiveName });
      await expect(row).toHaveCount(1);
      await expect(row.locator(`[data-cy="tag-chip-${tagId}"]`)).toHaveText(
        tagName
      );

      // The tag filter shows only the hives with the tag.
      await dataCy('input-table-search').fill('');
      await dataCy('btn-table-filter').click();
      await dataCy('filter-tag').click();
      await page
        .locator('.q-menu .q-item')
        .filter({ hasText: tagName })
        .click();
      await dataCy('btn-filter-apply').click();
      await expect(page.locator('tbody > tr')).toHaveCount(1);
      await expect(row).toHaveCount(1);

      await tableDeleteRow(hiveName);
    } finally {
      await deleteTag(page, request, tagId);
    }
  });

  test('hive and apiary details show the hive tags', async ({
    page,
    dataCy,
    request
  }) => {
    await page.goto('/table/hive');
    await expect(page.locator('.q-table')).toBeAttached();
    const tagName = `tag${Date.now()}`;
    const tagId = await createTag(page, request, tagName, ['hive']);
    const hives = await request.get(`${backendURL}/api/v1/hive`, {
      headers: headers(page),
      params: { limit: 1, modus: true, details: true }
    });
    expect(hives.ok()).toBe(true);
    const [hive] = (
      (await hives.json()) as {
        results: {
          id: number;
          hive_location: { apiary_id: number };
          tags?: { id: number }[];
        }[];
      }
    ).results;
    expect(hive).toBeDefined();
    // The test gives the tags of the hive back at the end.
    const tagIds = (hive!.tags ?? []).map(tag => tag.id);

    try {
      const patched = await request.patch(`${backendURL}/api/v1/hive`, {
        headers: headers(page),
        data: { ids: [hive!.id], data: { tag_ids: [...tagIds, tagId] } }
      });
      expect(patched.ok()).toBe(true);

      await page.goto(`/detail/hive/${hive!.id}`);
      await page.locator('.q-expansion-item .q-item').first().click();
      await expect(dataCy('hive-detail-tags')).toContainText(tagName);

      await page.goto(`/detail/apiary/${hive!.hive_location.apiary_id}`);
      await expect(
        dataCy('apiary-hive-tags').filter({ hasText: tagName })
      ).toHaveCount(1);
    } finally {
      await request.patch(`${backendURL}/api/v1/hive`, {
        headers: headers(page),
        data: { ids: [hive!.id], data: { tag_ids: tagIds } }
      });
      await deleteTag(page, request, tagId);
    }
  });

  test('the field setting hides the tags field, an edit keeps the tags', async ({
    page,
    dataCy,
    request
  }) => {
    const tagsToggle = page
      .locator('.q-toggle')
      .filter({ hasText: t('setting.hintGeneralTags') });
    const setTagsField = async (on: boolean) => {
      await page.goto('/setting/field');
      await expect(tagsToggle).toBeVisible();
      if ((await tagsToggle.getAttribute('aria-checked')) !== String(on)) {
        const saved = page.waitForResponse(
          response =>
            response.url().includes('/v1/fieldsetting') &&
            response.request().method() === 'PATCH'
        );
        await tagsToggle.click();
        await saved;
      }
      await expect(tagsToggle).toHaveAttribute('aria-checked', String(on));
    };

    await page.goto('/table/hive');
    const tagId = await createTag(page, request, `tag${Date.now()}`, ['hive']);
    const hiveName = `hive${Date.now()}`;
    const created = await request.post(`${backendURL}/api/v1/hive`, {
      headers: headers(page),
      data: {
        name: hiveName,
        apiary_id: await firstApiaryId(page, request),
        date: '2026-01-01',
        start: 0,
        repeat: 1,
        tag_ids: [tagId]
      }
    });
    expect(created.ok()).toBe(true);
    const [hiveId] = (await created.json()) as number[];

    try {
      await setTagsField(false);

      await page.goto('/table/hive');
      await dataCy('input-table-search').fill(hiveName);
      const row = page.locator('tbody > tr').filter({ hasText: hiveName });
      await expect(row).toHaveCount(1);
      await row.locator('.q-checkbox').click();
      await dataCy('btn-table-edit').click();
      await expect(dataCy('form-hive')).toBeAttached();
      await expect(dataCy('input-tags')).toBeHidden();
      await dataCy('btn-form-update').click();
      await expect(dataCy('form-hive')).not.toBeAttached();

      const hive = await request.post(`${backendURL}/api/v1/hive/batchGet`, {
        headers: headers(page),
        data: { ids: [hiveId] }
      });
      const [saved] = (await hive.json()) as { tags: { id: number }[] }[];
      expect(saved!.tags.map(tag => tag.id)).toEqual([tagId]);
    } finally {
      await setTagsField(true);
      await request.patch(`${backendURL}/api/v1/hive/batchDelete?hard=true`, {
        headers: headers(page),
        data: { ids: [hiveId] }
      });
      await deleteTag(page, request, tagId);
    }
  });

  test('task forms show tags, except the harvest form', async ({
    page,
    dataCy
  }) => {
    await page.goto('/table/feed');
    await dataCy('btn-table-new').click();
    await expect(dataCy('form-quicktool')).toBeAttached();
    await expect(dataCy('input-tags')).toBeAttached();

    await page.goto('/table/harvest');
    await dataCy('btn-table-new').click();
    await expect(dataCy('form-quicktool')).toBeAttached();
    await expect(dataCy('input-tags')).not.toBeAttached();
  });
});
