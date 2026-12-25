import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { expect, test } from '../../support/user-helpers';

const backendURL =
  process.env.PLAYWRIGHT_BACKEND_URL ?? 'http://localhost:8101';
const apiOrigin = process.env.PLAYWRIGHT_API_ORIGIN ?? 'http://localhost:8001';

// Queens born in the year before the test year are in the first test year.
const year = new Date().getFullYear();
const born = year - 1;

const ratings = {
  temper: null,
  calm_comb: null,
  swarm: null,
  colony_strength: null,
  spring_development: null
};
const harvest = {
  early: null,
  summer: null,
  late: null,
  stock: null,
  total: null,
  unmapped: null
};
function row(id: number, name: string, values: Record<string, unknown>) {
  return {
    queen_id: id,
    name,
    date: `${born}-05-01`,
    placements: [
      {
        hive_id: id,
        hive_name: `Hive ${id}`,
        apiary_id: 1,
        apiary_name: 'Apiary',
        from_date: `${year}-01-01`,
        to_date: `${year + 1}-01-01`
      }
    ],
    days: 365,
    full_year: true,
    checkups: 3,
    above_max: false,
    ratings,
    harvest,
    ...values
  };
}

test.describe('user - Performance test', () => {
  test.afterEach(async ({ request }) => {
    const response = await request.patch(`${backendURL}/api/v1/company`, {
      headers: { origin: apiOrigin },
      data: { breeding_system: null }
    });
    expect(response.ok()).toBe(true);
  });

  test('needs a breeding mode', async ({ page, dataCy }) => {
    await page.goto('performance-test');
    await expect(dataCy('performance-test-mode-off')).toBeVisible();
    await expect(dataCy('performance-test-table')).not.toBeAttached();
    await dataCy('performance-test-setting-link').click();
    await expect(dataCy('page-setting-breeding')).toBeAttached();
    await expect(
      dataCy('setting-breeding-performance-test-link')
    ).not.toBeAttached();
  });

  test('preview and BeeBreed CSV', async ({ page, request, dataCy }) => {
    const response = await request.patch(`${backendURL}/api/v1/company`, {
      headers: { origin: apiOrigin },
      data: { breeding_system: 'beebreed' }
    });
    expect(response.ok()).toBe(true);
    let query: Record<string, string> = {};
    await page.route('**/v1/breeding/export?**', route => {
      query = Object.fromEntries(new URL(route.request().url()).searchParams);
      return route.fulfill({
        json: {
          breeding_system: 'beebreed',
          year,
          results: [
            row(1, `DE-44-101-1-${born}`, {
              ratings: { ...ratings, temper: 3.256, swarm: 2 },
              harvest: { ...harvest, early: 10.5, total: 10.5 }
            }),
            row(2, `DE-44-101-2-${born}`, {
              ratings: { ...ratings, temper: 2 }
            }),
            row(3, 'Queen 3', {
              full_year: false,
              days: 100,
              ratings: { ...ratings, temper: 4 }
            }),
            // No data: not selected and not in the file.
            row(4, `DE-44-101-4-${born}`, {}),
            // Second test year: not selected by default.
            row(5, `DE-44-101-5-${born - 1}`, {
              date: `${born - 1}-05-01`,
              ratings: { ...ratings, temper: 1 }
            })
          ]
        }
      });
    });

    await page.goto('performance-test');
    const table = dataCy('performance-test-table');
    await expect(table.locator('tbody tr')).toHaveCount(5);
    // With the mode on, the page has no link to the breeding mode.
    await expect(dataCy('performance-test-setting-link')).not.toBeAttached();
    // The server filters by birth year, first test year by default.
    expect(query).toEqual({ year: `${year}`, birth_year: `${born}` });
    // Queen 3: no valid code and not in a hive for the full year. Queen 4:
    // no ratings. Queen 5: second test year.
    await expect(dataCy('performance-test-warning')).toHaveCount(4);
    await expect(dataCy('performance-test-beebreed-link')).toHaveAttribute(
      'href',
      'https://beebreed.eu'
    );
    // Queen 2 has no harvest and no swarm rating: the upload deletes her
    // stored GESAMT, TEIL1 and SCHWARM.
    const partial = dataCy('performance-test-partial');
    await expect(partial).toHaveCount(3);
    await expect(partial.first()).toContainText(`DE-44-101-2-${born}`);

    const downloadPromise = page.waitForEvent('download');
    await dataCy('performance-test-download').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`beebreed_${year}.csv`);
    const path = await download.path();
    expect(await readFile(path!, 'utf8')).toBe(
      '1A;GESAMT;TEIL1;SANFT;SCHWARM\r\n' +
        `DE-44-101-1-${born};10.5;10.5;3.26;2\r\n` +
        `DE-44-101-2-${born};;;2;\r\n`
    );

    // With a queen of a later test year, the file has JST for all queens
    // and ZWEITLP for that queen.
    await table.locator('tbody tr').nth(4).locator('.q-checkbox').click();
    const laterPromise = page.waitForEvent('download');
    await dataCy('performance-test-download').click();
    const later = await laterPromise;
    expect(await readFile((await later.path())!, 'utf8')).toBe(
      '1A;JST;ZWEITLP;GESAMT;TEIL1;SANFT;SCHWARM\r\n' +
        `DE-44-101-1-${born};${year};;10.5;10.5;3.26;2\r\n` +
        `DE-44-101-2-${born};${year};;;;2;\r\n` +
        `DE-44-101-5-${born - 1};${year};j;;;1;\r\n`
    );

    // Short warning label, full text in the tooltip.
    const warning = dataCy('performance-test-warning').filter({
      hasText: 'Test year 2'
    });
    await expect(warning).toHaveCount(1);
    await warning.hover();
    await expect(page.locator('.q-tooltip')).toContainText(
      'BeeBreed accepts it only at the highest expertise level'
    );

    // The search filters by queen and by hive.
    const search = dataCy('performance-test-search');
    await search.fill('Queen 3');
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(table.locator('tbody tr')).toContainText('No queen code');
    await search.fill('Hive 2');
    await expect(table.locator('tbody tr')).toHaveCount(1);
    await expect(table.locator('tbody tr')).toContainText(
      `DE-44-101-2-${born}`
    );

    // All birth years: the request has no birth year.
    await dataCy('performance-test-birth-year').locator('.q-field').click();
    await page.locator('.q-menu .q-item').last().click();
    await expect.poll(() => query).toEqual({ year: `${year}` });
  });
});
