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
    const questions: object[] = [];
    Object.assign(window, {
      questions,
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
      const question = await input.clone().json();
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
      questions.push(question);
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

/** Ask a question and wait until its answer can start. Returns the request ID. */
async function ask(page: Page, question: string): Promise<string> {
  const count = await page.evaluate(() => (window as any).questions.length);
  const input = page.locator('[data-cy="wizbee-question"]');
  await input.fill(question);
  await input.press('Enter');
  await page.waitForFunction(
    count => (window as any).questions.length > count,
    count
  );
  return await page.evaluate(() => (window as any).questions.at(-1).requestId);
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
  const requestId = await ask(page, 'Feed hive 1608');
  await send(page, { type: 'tool_call', toolName: 'createFeed' });
  await expect(dataCy('wizbee-tool-running')).toBeVisible();

  await dataCy('wizbee-stop').click();
  expect(requestId).toMatch(/^[\da-f-]{36}$/);
  await expect.poll(() => cancelled.requestId).toBe(requestId);
  // The server completes the tool that already runs, then it ends the answer.
  await expect(dataCy('wizbee-tool-running')).toBeVisible();
  await send(page, {
    type: 'tool_result',
    toolName: 'createFeed',
    toolOutput: [1]
  });
  await expect(dataCy('wizbee-tool-running')).toHaveCount(0);
  await expect(dataCy('wizbee-tool')).toBeVisible();
  await page.evaluate(() => (window as any).endAnswer());
  await expect(dataCy('wizbee-stop')).toHaveCount(0);
});

test('does not read an answer aloud after stop', async ({ page, dataCy }) => {
  const spoken: string[] = [];
  await page.route('**/api/v1/wizbee/speech', route => {
    spoken.push(route.request().url());
    return route.fulfill({ status: 502, json: {} });
  });
  // The server has completed the answer already, so its end still arrives.
  await page.route('**/api/v1/wizbee/ask/cancel', route =>
    route.fulfill({ json: { cancelled: false } })
  );
  await dataCy('wizbee-voice-output').click();
  await ask(page, 'How many hives?');
  await send(page, { type: 'text', content: 'You have 3 hives.' });
  const cancel = page.waitForResponse('**/api/v1/wizbee/ask/cancel');
  await dataCy('wizbee-stop').click();
  await cancel;
  await send(page, { type: 'speech', content: 'Three hives.' });
  await page.evaluate(() => (window as any).endAnswer());

  await expect(dataCy('wizbee-stop')).toHaveCount(0);
  await expect(dataCy('wizbee-speech')).toBeVisible();
  expect(spoken).toHaveLength(0);
});

test('tells the user when stop does not reach the server', async ({
  page,
  dataCy
}) => {
  await page.route('**/api/v1/wizbee/ask/cancel', route => route.abort());
  await ask(page, 'Feed hive 1608');
  await dataCy('wizbee-stop').click();
  await expect(dataCy('wizbee-error')).toContainText(t('error.wizbeeStop'));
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
  await expect(dataCy('wizbee-error')).toContainText(t('error.unknown'));
  await expect(dataCy('wizbee-answer')).toContainText('First part');
  await expect(dataCy('wizbee-stop')).toHaveCount(0);
});

test('a new question replaces the running answer', async ({ page, dataCy }) => {
  const cancelled: string[] = [];
  await page.route('**/api/v1/wizbee/ask/cancel', route => {
    cancelled.push(route.request().postDataJSON().requestId);
    return route.fulfill({ json: { cancelled: true } });
  });
  const first = await ask(page, 'First question');
  await send(page, { type: 'text', content: 'First answer' });
  await ask(page, 'Second question');
  await send(page, { type: 'text', content: 'Second answer' });
  // The first answer must not save records any more.
  await expect.poll(() => cancelled).toEqual([first]);
  await expect(dataCy('wizbee-messages')).toContainText('Second answer');
  await expect(dataCy('wizbee-stop')).toBeVisible();
  await expect(dataCy('wizbee-error')).toHaveCount(0);
});

test('removes unsafe HTML from an answer and keeps Markdown', async ({
  page,
  dataCy
}) => {
  await ask(page, 'Show the note');
  await send(page, {
    type: 'text',
    content:
      '**Bold** [docs](https://www.btree.at) [bad](javascript:alert(1)) <img src="x" onerror="window.hacked=true"><b onclick="window.hacked=true" style="position:fixed">Note</b><script>window.hacked=true</script>'
  });
  const answer = dataCy('wizbee-answer');
  await expect(answer.locator('strong')).toHaveText('Bold');
  await expect(answer.locator('b')).toHaveText('Note');
  await expect(answer.locator('a[href="https://www.btree.at"]')).toHaveText(
    'docs'
  );
  const html = await answer.innerHTML();
  expect(html).not.toMatch(/img|script|onclick|onerror|style/i);
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();
});
