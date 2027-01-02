import type { Page } from '@playwright/test';
import { expect, test } from '../../support/helpers';
import { t } from '../../support/i18n';

/**
 * Replaces the answer stream with one that the test controls. A mocked route
 * can only send the complete answer at once.
 */
async function mockAnswer(page: Page) {
  await page.addInitScript(() => {
    const originalFetch = window.fetch;
    const answers: ReadableStreamDefaultController<Uint8Array>[] = [];
    Object.assign(window, {
      sendChunk: (chunk: object, index: number) =>
        answers
          .at(index)!
          .enqueue(new TextEncoder().encode(`${JSON.stringify(chunk)}\n`)),
      endAnswer: () => answers.at(-1)!.close(),
      breakAnswer: () => answers.at(-1)!.error(new TypeError('network'))
    });
    window.fetch = async (input, init) => {
      if (
        !(input instanceof Request) ||
        !input.url.endsWith('/wizbee/ask/stream')
      ) {
        return originalFetch(input, init);
      }
      const body = new ReadableStream<Uint8Array>({
        start: controller => {
          answers.push(controller);
          input.signal.addEventListener('abort', () => {
            try {
              controller.error(new DOMException('Aborted', 'AbortError'));
            } catch {
              // The answer is already complete.
            }
          });
        }
      });
      return new Response(body);
    };
  });
}

async function send(page: Page, chunk: object, index = -1) {
  await page.evaluate(
    ([chunk, index]) => (window as any).sendChunk(chunk, index),
    [chunk, index] as const
  );
}

async function ask(page: Page, question: string) {
  const input = page.locator('.wizbee-chat__input input');
  await input.fill(question);
  await input.press('Enter');
}

test.beforeEach(async ({ page }) => {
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
  await page.route('**/api/v1/**', route =>
    route.fulfill({ json: { results: [], total: 0 } })
  );
  await mockAnswer(page);
  await page.goto('/wizbee');
});

test('stop cancels on the server and still shows the running step', async ({
  page,
  dataCy
}) => {
  let cancelled: { requestId?: string } = {};
  await page.route('**/api/v1/wizbee/ask/cancel', route => {
    cancelled = route.request().postDataJSON();
    return route.fulfill({ json: { cancelled: true } });
  });
  await ask(page, 'Feed hive 1608');
  await send(page, { type: 'tool_call', toolName: 'createFeed' });
  const tool = page.locator('.wizbee-chat__tool');
  await expect(tool.locator('.q-spinner')).toBeVisible();

  await dataCy('wizbee-stop').click();
  await expect.poll(() => cancelled.requestId).toMatch(/^[\da-f-]{36}$/);
  // The server completes the tool that already runs, then it ends the answer.
  await expect(tool.locator('.q-spinner')).toBeVisible();
  await send(page, {
    type: 'tool_result',
    toolName: 'createFeed',
    toolOutput: [1]
  });
  await expect(tool.locator('.q-spinner')).toHaveCount(0);
  await page.evaluate(() => (window as any).endAnswer());
  await expect(dataCy('wizbee-stop')).toHaveCount(0);
});

test('tells the user when stop does not reach the server', async ({
  page,
  dataCy
}) => {
  await page.route('**/api/v1/wizbee/ask/cancel', route => route.abort());
  await ask(page, 'Feed hive 1608');
  await dataCy('wizbee-stop').click();
  await expect(page.locator('.wizbee-chat')).toContainText(
    t('error.wizbeeStop')
  );
  // The answer still runs, so the user can try again.
  await expect(dataCy('wizbee-stop')).toBeEnabled();
});

test('a lost connection ends the answer with an error', async ({
  page,
  dataCy
}) => {
  await ask(page, 'Feed hive 1608');
  await send(page, { type: 'text', content: 'First part' });
  await page.evaluate(() => (window as any).breakAnswer());
  await expect(page.locator('.wizbee-chat')).toContainText(t('error.unknown'));
  await expect(page.locator('.wizbee-chat')).toContainText('First part');
  await expect(dataCy('wizbee-stop')).toHaveCount(0);
});

test('a new question replaces the running answer', async ({ page, dataCy }) => {
  await ask(page, 'First question');
  await send(page, { type: 'text', content: 'First answer' });
  await ask(page, 'Second question');
  await send(page, { type: 'text', content: 'Second answer' });
  const chat = page.locator('.wizbee-chat__messages');
  await expect(chat).toContainText('Second answer');
  await expect(dataCy('wizbee-stop')).toBeVisible();
  await expect(page.locator('.wizbee-chat .q-banner')).toHaveCount(0);
});

test('removes unsafe HTML from an answer and keeps Markdown', async ({
  page
}) => {
  await ask(page, 'Show the note');
  await send(page, {
    type: 'text',
    content:
      '**Bold** [docs](https://www.btree.at) [bad](javascript:alert(1)) <img src="x" onerror="window.hacked=true"><b onclick="window.hacked=true" style="position:fixed">Note</b><script>window.hacked=true</script>'
  });
  const answer = page.locator('.wizbee-chat__markdown');
  await expect(answer.locator('strong')).toHaveText('Bold');
  await expect(answer.locator('b')).toHaveText('Note');
  await expect(answer.locator('a[href="https://www.btree.at"]')).toHaveText(
    'docs'
  );
  const html = await answer.innerHTML();
  expect(html).not.toMatch(/img|script|onclick|onerror|style/i);
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();
});
