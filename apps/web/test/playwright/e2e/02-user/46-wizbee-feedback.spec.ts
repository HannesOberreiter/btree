import type { Page } from '@playwright/test';
import { expect, test } from '../../support/helpers';
import { t } from '../../support/i18n';

let ratings: any[];
let chats: any[];
let chatStatus: number;
let lastChunk: object | null;

test.beforeEach(async ({ page }) => {
  ratings = [];
  chats = [];
  chatStatus = 200;
  lastChunk = { type: 'done', topic: 'queen' };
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
    if (path.endsWith('/wizbee/ask/stream')) {
      const chunks = [
        { type: 'tool_call', toolName: 'listQueens', toolInput: {} },
        {
          type: 'tool_result',
          toolName: 'listQueens',
          toolOutput: { name: 'Secret queen' }
        },
        { type: 'text', content: 'You have **no** queens.' },
        ...(lastChunk ? [lastChunk] : [])
      ];
      return route.fulfill({
        contentType: 'application/x-ndjson',
        body: chunks.map(chunk => `${JSON.stringify(chunk)}\n`).join('')
      });
    }
    if (path.endsWith('/wizbee/feedback')) {
      ratings.push(route.request().postDataJSON());
      return route.fulfill({ json: { saved: true } });
    }
    if (path.endsWith('/wizbee/feedback/chat')) {
      chats.push(route.request().postDataJSON());
      return route.fulfill({
        status: chatStatus,
        json:
          chatStatus === 200
            ? { saved: true }
            : { statusCode: chatStatus, message: 'Too many chats sent today' }
      });
    }
    return route.fulfill({ json: { results: [], total: 0 } });
  });
  await page.goto('/wizbee');
});

async function ask(page: Page, question: string) {
  const answers = page.locator('[data-cy="wizbee-answer"]');
  const count = await answers.count();
  const input = page.locator('[data-cy="wizbee-question"]');
  await input.fill(question);
  await input.press('Enter');
  await expect(answers).toHaveCount(count + 1);
}

test('thumbs up sends only the rating and the topic', async ({
  page,
  dataCy
}) => {
  await ask(page, 'Which queens do I have?');
  await dataCy('wizbee-rate-up').click();

  await expect.poll(() => ratings).toEqual([{ rating: 'up', topic: 'queen' }]);
  await expect(dataCy('wizbee-rate-up')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(dataCy('wizbee-rate-down')).toBeDisabled();
  await expect(dataCy('wizbee-feedback-open')).toHaveCount(0);
});

test('shows the exact chat before it is sent', async ({ page, dataCy }) => {
  await ask(page, 'Which queens do I have?');
  await dataCy('wizbee-rate-down').click();
  await expect
    .poll(() => ratings)
    .toEqual([{ rating: 'down', topic: 'queen' }]);

  await dataCy('wizbee-feedback-open').click();
  await expect(dataCy('wizbee-feedback-message')).toHaveText([
    `${t('wizbeeFeedback.you')}: Which queens do I have?`,
    `${t('wizbeeFeedback.step')}: listQueens`,
    'WizBee: You have **no** queens.'
  ]);
  expect(chats).toHaveLength(0);

  await page
    .locator('[data-cy="wizbee-feedback-comment"]')
    .fill('I have three.');
  await dataCy('wizbee-feedback-send').click();
  await expect(dataCy('wizbee-feedback-dialog')).toHaveCount(0);
  await expect(dataCy('wizbee-feedback-open')).toHaveCount(0);
  // No result of a tool, the dialog does not show it.
  expect(chats).toEqual([
    {
      topic: 'queen',
      comment: 'I have three.',
      messages: [
        { role: 'user', content: 'Which queens do I have?' },
        { role: 'tool', content: 'listQueens' },
        { role: 'model', content: 'You have **no** queens.' }
      ]
    }
  ]);
});

test('sends nothing after cancel, and keeps the dialog after an error', async ({
  page,
  dataCy
}) => {
  await ask(page, 'Which queens do I have?');
  await dataCy('wizbee-rate-down').click();
  await dataCy('wizbee-feedback-open').click();
  await dataCy('btn-close-dialog').click();
  await expect(dataCy('wizbee-feedback-dialog')).toHaveCount(0);
  expect(chats).toHaveLength(0);

  chatStatus = 429;
  await dataCy('wizbee-feedback-open').click();
  await page.locator('[data-cy="wizbee-feedback-comment"]').fill('My text');
  await dataCy('wizbee-feedback-send').click();
  await expect.poll(() => chats.length).toBe(1);
  await expect(dataCy('wizbee-feedback-send')).toBeEnabled();
  await expect(page.locator('[data-cy="wizbee-feedback-comment"]')).toHaveValue(
    'My text'
  );
});

test('sends the chat only up to the rated answer', async ({ page, dataCy }) => {
  await ask(page, 'First question');
  await ask(page, 'Second question');
  await dataCy('wizbee-rate-down').first().click();
  await dataCy('wizbee-feedback-open').click();
  await expect(dataCy('wizbee-feedback-message')).toHaveCount(3);
  await dataCy('wizbee-feedback-send').click();
  await expect.poll(() => chats.length).toBe(1);
  expect(JSON.stringify(chats)).not.toContain('Second question');
});

test('an incomplete answer and an old server get no feedback', async ({
  page,
  dataCy
}) => {
  lastChunk = { type: 'done' };
  await ask(page, 'First question');
  lastChunk = null;
  await ask(page, 'Second question');
  await expect(dataCy('wizbee-rate-up')).toHaveCount(0);
});
