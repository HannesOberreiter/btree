import type { Page } from '@playwright/test';
import { expect, test } from '../../support/helpers';
import { t } from '../../support/i18n';

interface Chat {
  id: string;
  title: string;
  lastActivity: number;
  runningRequestId: string | null;
  messages: { role: string; content: string; requestId?: string }[];
}

/** The chats on the server, as all devices of the user see them. */
let chats: Chat[];
let asked: any[];
let cancelled: string[];
let askStatus: number;

const now = () => Math.floor(Date.now() / 1000);

function chat(id: string, hoursAgo: number, text: string): Chat {
  return {
    id,
    title: text,
    lastActivity: now() - hoursAgo * 3600,
    runningRequestId: null,
    messages: [
      { role: 'user', content: text },
      { role: 'model', content: `Answer to ${text}` }
    ]
  };
}

test.beforeEach(async ({ page }) => {
  chats = [];
  asked = [];
  cancelled = [];
  askStatus = 200;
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
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/wizbee/chats')) {
      return route.fulfill({
        json: chats
          .toSorted((a, b) => b.lastActivity - a.lastActivity)
          .map(({ id, title, lastActivity }) => ({ id, title, lastActivity }))
      });
    }
    if (path.includes('/wizbee/chats/')) {
      const found = chats.find(c => path.endsWith(c.id));
      if (request.method() === 'DELETE') {
        chats = chats.filter(c => c !== found);
        return route.fulfill({ json: { deleted: Boolean(found) } });
      }
      return found
        ? route.fulfill({ json: found })
        : route.fulfill({ status: 404, json: { statusCode: 404 } });
    }
    if (path.endsWith('/wizbee/ask/cancel')) {
      cancelled.push(request.postDataJSON().requestId);
      return route.fulfill({ json: { cancelled: true } });
    }
    if (path.endsWith('/wizbee/ask/stream')) {
      const body = request.postDataJSON();
      asked.push(body);
      if (askStatus !== 200) {
        return route.fulfill({
          status: askStatus,
          json: { statusCode: askStatus }
        });
      }
      const saved = chats.find(c => c.id === body.chatId);
      const turn = [
        { role: 'user', content: body.question },
        { role: 'model', content: `Answer to ${body.question}` }
      ];
      if (saved) {
        saved.messages.push(...turn);
        saved.lastActivity = now();
      } else {
        chats.push({ ...chat(body.chatId, 0, body.question), messages: turn });
      }
      const answer = { type: 'text', content: `Answer to ${body.question}` };
      return route.fulfill({
        contentType: 'application/x-ndjson',
        body: `${JSON.stringify(answer)}\n{"type":"done"}\n`
      });
    }
    return route.fulfill({ json: { results: [], total: 0 } });
  });
});

async function ask(page: Page, question: string) {
  const input = page.locator('[data-cy="wizbee-question"]');
  await input.fill(question);
  await input.press('Enter');
}

async function openDialog(page: Page) {
  await page
    .getByRole('button')
    .filter({ has: page.locator('img[alt="WizBee"]') })
    .click();
}

test('continues the chat after closing the dialog and after a reload', async ({
  page,
  dataCy
}) => {
  await page.goto('/sugar_water_calculator');
  await openDialog(page);
  await ask(page, 'First question');
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to First question');
  await dataCy('btn-close-dialog').click();
  await expect(dataCy('wizbee-messages')).toHaveCount(0);

  await openDialog(page);
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to First question');
  await page.reload();
  await openDialog(page);
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to First question');

  await ask(page, 'Second question');
  await expect(dataCy('wizbee-answer')).toHaveCount(2);
  expect(asked[1].chatId).toBe(asked[0].chatId);
  expect(chats).toHaveLength(1);
});

test('starts empty after an old chat, and opens it from the list', async ({
  page,
  dataCy
}) => {
  chats = [chat('old', 13, 'Old question'), chat('older', 50, 'Older one')];
  let opened = 0;
  page.on('request', request => {
    if (request.url().includes('/wizbee/chats/')) {
      opened++;
    }
  });
  await page.goto('/wizbee');
  await dataCy('wizbee-chats').click();
  expect(opened).toBe(0);
  await expect(dataCy('wizbee-answer')).toHaveCount(0);
  await expect(dataCy('wizbee-chat-item')).toHaveCount(2);
  await dataCy('wizbee-chat-item').nth(1).click();
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to Older one');

  await ask(page, 'More');
  await expect(dataCy('wizbee-answer')).toHaveCount(2);
  expect(asked[0].chatId).toBe('older');
});

test('new starts another chat and keeps the last one', async ({
  page,
  dataCy
}) => {
  chats = [chat('recent', 1, 'Recent question')];
  await page.goto('/wizbee');
  await expect(dataCy('wizbee-answer')).toHaveCount(1);
  await dataCy('wizbee-new').click();
  await expect(dataCy('wizbee-answer')).toHaveCount(0);
  await ask(page, 'Other topic');
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to Other topic');

  expect(asked[0].chatId).not.toBe('recent');
  expect(asked[0].history).toEqual([]);
  await dataCy('wizbee-chats').click();
  await expect(dataCy('wizbee-chat-item')).toHaveCount(2);
});

test('ignores a slow chat when the user opened another one', async ({
  page,
  dataCy
}) => {
  chats = [chat('slow', 20, 'Slow one'), chat('fast', 30, 'Fast one')];
  let release = () => {};
  const released = new Promise<void>(resolve => (release = resolve));
  await page.route('**/wizbee/chats/slow', async route => {
    await released;
    await route.fallback();
  });
  await page.goto('/wizbee');
  await dataCy('wizbee-chats').click();
  await dataCy('wizbee-chat-item').first().click();
  await dataCy('wizbee-chats').click();
  await dataCy('wizbee-chat-item').last().click();
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to Fast one');

  const late = page.waitForResponse('**/wizbee/chats/slow');
  release();
  await late;
  await page.waitForTimeout(200);
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to Fast one');
});

test('deletes a chat only after the confirmation', async ({ page, dataCy }) => {
  chats = [chat('recent', 1, 'Recent question'), chat('old', 20, 'Old one')];
  await page.goto('/wizbee');
  await expect(dataCy('wizbee-answer')).toHaveCount(1);
  await dataCy('wizbee-chats').click();
  await dataCy('wizbee-chat-delete').first().click();
  expect(chats).toHaveLength(2);
  await dataCy('wizbee-chat-delete-confirm').click();

  await expect(dataCy('wizbee-answer')).toHaveCount(0);
  expect(chats.map(c => c.id)).toEqual(['old']);
  await dataCy('wizbee-chats').click();
  await expect(dataCy('wizbee-chat-item')).toHaveCount(1);
});

test('shows an answer that is still running, and can stop it', async ({
  page,
  dataCy
}) => {
  const running = chat('running', 0, 'Slow question');
  const answer = running.messages.pop()!;
  running.runningRequestId = 'request-1';
  chats = [running];
  await page.goto('/wizbee');
  await expect(dataCy('wizbee-messages')).toContainText('Slow question');
  await dataCy('wizbee-stop').click();
  await expect.poll(() => cancelled).toEqual(['request-1']);

  running.messages.push(answer);
  running.runningRequestId = null;
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to Slow question');
  await expect(dataCy('wizbee-stop')).toHaveCount(0);
});

test('gets the complete answer after a lost connection', async ({
  page,
  dataCy
}) => {
  await page.goto('/wizbee');
  await page.route('**/api/v1/wizbee/ask/stream', route => {
    const body = route.request().postDataJSON();
    const saved = chat(body.chatId, 0, body.question);
    saved.messages[0] = {
      role: 'user',
      content: body.question,
      requestId: body.requestId
    };
    chats.push(saved);
    return route.abort();
  });
  await ask(page, 'In the apiary');
  await expect(dataCy('wizbee-answer')).toHaveText('Answer to In the apiary');
  await expect(dataCy('wizbee-error')).toHaveCount(0);
});

test('keeps the question on the screen when the server did not get it', async ({
  page,
  dataCy
}) => {
  // The same text as an earlier question, like a second "Yes".
  chats = [chat('recent', 1, 'Yes')];
  await page.goto('/wizbee');
  await expect(dataCy('wizbee-answer')).toHaveCount(1);
  await page.route('**/api/v1/wizbee/ask/stream', route => route.abort());
  const recovery = page.waitForResponse('**/wizbee/chats/recent');
  await ask(page, 'Yes');
  await recovery;
  // Time for a wrong replacement of the chat.
  await page.waitForTimeout(200);
  await expect(dataCy('wizbee-error')).toContainText(t('error.unknown'));
  await expect(
    dataCy('wizbee-messages').getByText('Yes', { exact: true })
  ).toHaveCount(2);
});

test('shows why the server refuses a question', async ({ page, dataCy }) => {
  askStatus = 429;
  await page.goto('/wizbee');
  await ask(page, 'Too much');
  await expect(dataCy('wizbee-error')).toContainText(t('error.tokenLimit'));
});

test('shows what another device added when the user comes back', async ({
  page,
  dataCy
}) => {
  const shared = chat('shared', 1, 'From the phone');
  chats = [shared];
  await page.goto('/wizbee');
  await expect(dataCy('wizbee-answer')).toHaveCount(1);
  shared.messages.push(
    { role: 'user', content: 'From the desktop' },
    { role: 'model', content: 'Desktop answer' }
  );
  shared.lastActivity = now();
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange'))
  );
  await expect(dataCy('wizbee-answer').last()).toHaveText('Desktop answer');
});
