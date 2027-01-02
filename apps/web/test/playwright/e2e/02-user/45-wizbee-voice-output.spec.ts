import type { Page, Route } from '@playwright/test';
import { expect, test } from '../../support/helpers';
import { t } from '../../support/i18n';

/** A WAV with silence. */
function wav(seconds: number): Buffer {
  const rate = 8000;
  const size = rate * seconds;
  const file = Buffer.alloc(44 + size, 128);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + size, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate, 28);
  file.writeUInt16LE(1, 32);
  file.writeUInt16LE(8, 34);
  file.write('data', 36);
  file.writeUInt32LE(size, 40);
  return file;
}

let asked: any[];
let spoken: any[];
let answerSpeech: (route: Route) => Promise<void>;

test.beforeEach(async ({ page }) => {
  asked = [];
  spoken = [];
  answerSpeech = route =>
    route.fulfill({ contentType: 'audio/mpeg', body: wav(30) });

  await page.addInitScript(() => {
    localStorage.setItem(
      'user',
      JSON.stringify({ lang: 'en', format: 'YYYY-MM-DD' })
    );
    localStorage.setItem(
      'company',
      JSON.stringify({ rank: 1, paid: '2999-01-01' })
    );
    localStorage.setItem('refresh', JSON.stringify(new Date().toISOString()));
  });
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/wizbee/usage')) {
      return route.fulfill({
        json: {
          totalInputTokens: 0,
          totalOutputTokens: 0,
          totalRequests: 1,
          estimatedCostEUR: 0,
          monthlyLimitEUR: 2,
          remainingBudgetEUR: 2,
          isOverBudget: false
        }
      });
    }
    if (path.endsWith('/wizbee/ask/stream')) {
      const body = route.request().postDataJSON();
      asked.push(body);
      const chunks: object[] = [{ type: 'text', content: 'The full answer.' }];
      if (body.voice) {
        chunks.push({ type: 'speech', content: 'The summary.' });
      }
      chunks.push({ type: 'done' });
      return route.fulfill({
        contentType: 'application/x-ndjson',
        body: chunks.map(chunk => `${JSON.stringify(chunk)}\n`).join('')
      });
    }
    if (path.endsWith('/wizbee/speech')) {
      spoken.push(route.request().postDataJSON());
      return answerSpeech(route);
    }
    return route.fulfill({ json: { results: [], total: 0 } });
  });
  await page.goto('/wizbee');
});

const toggle = (page: Page) => page.locator('[data-cy="wizbee-voice-output"]');
const speechButton = (page: Page) => page.locator('[data-cy="wizbee-speech"]');

async function ask(page: Page) {
  const answers = page.locator('[data-cy="wizbee-answer"]');
  const count = await answers.count();
  const input = page.locator('[data-cy="wizbee-question"]');
  await input.fill('How many hives?');
  await input.press('Enter');
  await expect(answers).toHaveCount(count + 1);
}

const expectPlaying = (page: Page) =>
  expect(speechButton(page).last()).toHaveAttribute(
    'aria-label',
    t('voice.outputStop')
  );
const expectStopped = (page: Page) =>
  expect(speechButton(page).last()).toHaveAttribute(
    'aria-label',
    t('voice.outputPlay')
  );

test('is off by default and then requests no speech', async ({ page }) => {
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await ask(page);

  expect(asked[0]).not.toHaveProperty('voice');
  expect(spoken).toHaveLength(0);
  await expect(speechButton(page)).toHaveCount(0);
});

test('reads the summary of each answer, and keeps the setting', async ({
  page
}) => {
  await toggle(page).click();
  await ask(page);

  await expectPlaying(page);
  expect(asked[0].voice).toBe('en');
  expect(spoken).toEqual([{ text: 'The summary.', language: 'en' }]);
  await expect(page.locator('[data-cy="wizbee-messages"]')).not.toContainText(
    'The summary.'
  );

  await page.reload();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
});

test('stops and replays without a second request', async ({ page }) => {
  await toggle(page).click();
  await ask(page);
  await expectPlaying(page);

  await speechButton(page).click();
  await expectStopped(page);
  await speechButton(page).click();
  await expectPlaying(page);
  expect(spoken).toHaveLength(1);
});

test('shows the play button again when the speech ends', async ({ page }) => {
  answerSpeech = route =>
    route.fulfill({ contentType: 'audio/mpeg', body: wav(3) });
  await toggle(page).click();
  await ask(page);
  await expectPlaying(page);
  await expectStopped(page);
});

test('stops with the toggle and with a new question', async ({ page }) => {
  await toggle(page).click();
  await ask(page);
  await expectPlaying(page);
  await ask(page);
  await expectPlaying(page);
  await expect(speechButton(page).first()).toHaveAttribute(
    'aria-label',
    t('voice.outputPlay')
  );

  await toggle(page).click();
  await expectStopped(page);
});

test('stops when the recording of a question starts', async ({
  page,
  context
}) => {
  await context.grantPermissions(['microphone']);
  await toggle(page).click();
  await ask(page);
  await expectPlaying(page);
  await page.getByTitle(t('voice.start')).click();
  await expectStopped(page);
});

test('stops when the dialog closes', async ({ page }) => {
  await page.goto('/sugar_water_calculator');
  // The audio element is not in the document, so record it when it plays.
  await page.evaluate(() => {
    const Native = window.Audio;
    window.Audio = class extends Native {
      constructor() {
        super();
        (window as any).speechAudio = this;
      }
    };
  });
  const isPaused = () =>
    page.evaluate(() => (window as any).speechAudio.paused as boolean);
  await page
    .getByRole('button')
    .filter({ has: page.locator('img[alt="WizBee"]') })
    .click();
  await toggle(page).click();
  await ask(page);
  await expectPlaying(page);
  await expect.poll(isPaused).toBe(false);
  await page.locator('[data-cy="btn-close-dialog"]').click();
  await expect.poll(isPaused).toBe(true);
});

test('stays silent when the dialog closes before the answer arrives', async ({
  page
}) => {
  let release = () => {};
  const closed = new Promise<void>(resolve => (release = resolve));
  await page.route('**/api/v1/wizbee/ask/stream', async route => {
    await closed;
    await route.fallback();
  });
  await page.goto('/sugar_water_calculator');
  await page
    .getByRole('button')
    .filter({ has: page.locator('img[alt="WizBee"]') })
    .click();
  await toggle(page).click();
  const input = page.locator('[data-cy="wizbee-question"]');
  await input.fill('How many hives?');
  await input.press('Enter');
  await page.locator('[data-cy="btn-close-dialog"]').click();
  await expect(toggle(page)).toHaveCount(0);

  // The chat reads the usage again after the complete answer.
  const usage = page.waitForRequest('**/api/v1/wizbee/usage*');
  release();
  await usage;
  expect(asked).toHaveLength(1);
  expect(spoken).toHaveLength(0);
});

test('keeps the text answer without an error when speech fails', async ({
  page
}) => {
  answerSpeech = route =>
    route.fulfill({ status: 502, json: { message: 'failed' } });
  await toggle(page).click();
  await ask(page);

  await expectStopped(page);
  expect(spoken).toHaveLength(1);
  await expect(page.locator('[data-cy="wizbee-messages"]')).toContainText(
    'The full answer.'
  );
  await expect(page.locator('.q-notification')).toHaveCount(0);

  // A tap on play is a request of the user, so there the error is shown.
  await speechButton(page).click();
  await expect(page.locator('.q-notification')).toContainText(
    t('error.voiceOutput')
  );
});
