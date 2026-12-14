import { devices } from '@playwright/test';
import { expect, test } from '../../support/user-helpers';

// A describe group cannot change the browser type, so drop it.
const { defaultBrowserType: _, ...pixel7 } = devices['Pixel 7'];

test.describe('user - Pest map identification', () => {
  for (const [path, document] of [
    ['/map/vespa_velutina', /\/documents\/vespa_velutina_[a-z]{2}\.pdf$/],
    ['/map/aethina_tumida', /\/documents\/aethina_tumida_[a-z]{2}\.pdf$/]
  ] as const) {
    test(`${path} shows the identification PDF`, async ({ page, dataCy }) => {
      // The e2e build uses a dummy Matomo host, which script-src blocks.
      // Only frame-src matters for the PDF iframe.
      const cspViolations: string[] = [];
      page.on('console', message => {
        if (message.text().includes('directive: "frame-src')) {
          cspViolations.push(message.text());
        }
      });
      await page.route('**.tile.openstreetmap.org/**', route => route.abort());
      await page.goto(path);

      const pdfResponse = page.waitForResponse(response =>
        document.test(new URL(response.url()).pathname)
      );
      await dataCy('tab-identification').click();

      const response = await pdfResponse;
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('application/pdf');
      await expect(dataCy('pest-identification-document')).toHaveAttribute(
        'src',
        document
      );
      expect(cspViolations).toEqual([]);
    });
  }
});

test.describe('user - Pest map identification on mobile', () => {
  // Chrome on Android cannot show a PDF in an iframe.
  test.use(pixel7);

  test('/map/vespa_velutina links to the identification PDF', async ({
    page,
    dataCy
  }) => {
    await page.route('**.tile.openstreetmap.org/**', route => route.abort());
    await page.goto('/map/vespa_velutina');
    await dataCy('tab-identification').click();

    await expect(dataCy('pest-identification-open')).toHaveAttribute(
      'href',
      /\/documents\/vespa_velutina_[a-z]{2}\.pdf$/
    );
    await expect(dataCy('pest-identification-document')).toHaveCount(0);
  });
});
