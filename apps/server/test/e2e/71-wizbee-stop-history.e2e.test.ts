import { randomUUID } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const mistral = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock('@mistralai/mistralai', () => ({
  Mistral: class {
    chat = { stream: mistral.stream };
    audio = {};
  },
}));

const tools = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('../../src/api/modules/wizbee_tools.module.js', async (original) => ({
  ...(await original<object>()),
  executeWizBeeTool: tools.execute,
}));

const { default: WizBeeController } =
  await import('../../src/api/controllers/wizbee.controller.js');
const { cancelWizBeeRun } =
  await import('../../src/services/wizbee.run.service.js');
const { KyselyServer } = await import('../../src/servers/kysely.server.js');
const { buildHistoryMessages, SHORTENED_NOTE, STOPPED_ANSWER, UNKNOWN_RESULT } =
  await import('../../src/services/wizbee.history.service.js');
const { demoUser, TestAgent } = await import('../utils.js');

const USAGE = { promptTokens: 100, completionTokens: 10 };

function textEvent(content: string, usage?: typeof USAGE) {
  return {
    data: { choices: [{ delta: { content }, finishReason: null }], usage },
  };
}

function toolEvent(name: string, args: object, usage = USAGE) {
  return {
    data: {
      choices: [
        {
          delta: {
            toolCalls: [
              {
                index: 0,
                id: 'abcdefghi',
                function: { name, arguments: JSON.stringify(args) },
              },
            ],
          },
          finishReason: 'tool_calls',
        },
      ],
      usage,
    },
  };
}

async function* events(...list: object[]) {
  yield* list;
}

/** Sends events, then waits like a slow model until the request is aborted. */
async function* hangingEvents(signal: AbortSignal, ...list: object[]) {
  yield* list;
  await new Promise((_resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'));
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort);
  });
}

describe('WizBee history for the model', () => {
  const question = { role: 'user', content: 'Feed hive 1608' } as const;
  const lookup = {
    role: 'tool',
    content: 'findHives',
    toolName: 'findHives',
    toolInput: '{"q":"1608"}',
    toolOutput: '{"hiveId":117}',
    toolDone: true,
  } as const;
  const proposal = { role: 'model', content: 'Shall I?' } as const;

  it('keeps the tool result of the previous turn', () => {
    const messages = buildHistoryMessages([question, lookup, proposal]);

    expect(messages).toEqual([
      { role: 'user', content: 'Feed hive 1608' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          {
            id: 'h00000000',
            type: 'function',
            function: { name: 'findHives', arguments: '{"q":"1608"}' },
          },
        ],
      },
      {
        role: 'tool',
        name: 'findHives',
        toolCallId: 'h00000000',
        content: '{"hiveId":117}',
      },
      { role: 'assistant', content: 'Shall I?' },
    ]);
  });

  it('adds consecutive calls to the text before them, with unique IDs', () => {
    const messages = buildHistoryMessages([
      question,
      { role: 'model', content: 'I search.' },
      lookup,
      lookup,
      proposal,
    ]);

    expect(messages.map((m) => m.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'tool',
      'assistant',
    ]);
    const caller = messages[1] as { content: string; toolCalls: any[] };
    expect(caller.content).toBe('I search.');
    const ids = caller.toolCalls.map((call) => call.id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(id).toMatch(/^[a-zA-Z0-9]{9}$/);
    expect(messages.slice(2, 4).map((m: any) => m.toolCallId)).toEqual(ids);
  });

  it('reports a tool without a result as unknown and closes the turn', () => {
    const messages = buildHistoryMessages([
      question,
      { ...lookup, toolOutput: undefined, toolInput: 'not json' },
    ]);

    expect(messages.at(-2)).toMatchObject({
      role: 'tool',
      content: UNKNOWN_RESULT,
    });
    expect(messages.at(-1)).toEqual({
      role: 'assistant',
      content: STOPPED_ANSWER,
    });
    expect((messages[1] as any).toolCalls[0].function.arguments).toBe('{}');
  });

  it('closes a stopped turn before the next question', () => {
    const messages = buildHistoryMessages([question, lookup, question]);

    expect(messages.map((m) => m.role)).toEqual([
      'user',
      'assistant',
      'tool',
      'assistant',
      'user',
    ]);
    expect(messages[3].content).toBe(STOPPED_ANSWER);
  });

  it('counts turns and not tool calls, and never starts with a tool', () => {
    const history = Array.from({ length: 12 }, (_, i) => [
      { role: 'user' as const, content: `Question ${i}` },
      lookup,
      lookup,
      lookup,
      proposal,
    ]).flat();
    const messages = buildHistoryMessages(history);

    const questions = messages.filter((m) => m.role === 'user');
    expect(questions).toHaveLength(10);
    expect(messages[0]).toEqual({ role: 'user', content: 'Question 2' });
  });

  it('shortens old results and very long recent ones', () => {
    const long = { ...lookup, toolOutput: 'x'.repeat(10_000) };
    const messages = buildHistoryMessages(
      Array.from({ length: 3 }, () => [question, long, proposal]).flat(),
    );
    const results = messages
      .filter((m) => m.role === 'tool')
      .map((m) => m.content);

    expect(results.map((r) => r.length - SHORTENED_NOTE.length)).toEqual([
      300, 8_000, 8_000,
    ]);
    for (const result of results) {
      expect(result.endsWith(SHORTENED_NOTE)).toBe(true);
    }
  });
});

describe('WizBee history size', () => {
  it('limits the sum of all recent results', () => {
    const messages = buildHistoryMessages([
      { role: 'user', content: 'Compare all hives' },
      ...Array.from({ length: 7 }, (_, i) => ({
        role: 'tool' as const,
        content: 'getHiveDetail',
        toolOutput: String(i).repeat(8_000),
      })),
    ]);
    const lengths = messages
      .filter((m) => m.role === 'tool')
      .map((m) => m.content.replace(SHORTENED_NOTE, '').length);

    // 40,000 characters for the newest five, and the minimum for the others.
    expect(lengths).toEqual([300, 300, 8_000, 8_000, 8_000, 8_000, 8_000]);
  });
});

describe('WizBee stop', () => {
  const db = KyselyServer.getInstance().db;
  let companyId = 0;

  beforeAll(async () => {
    const company = await db
      .insertInto('companies')
      .values({
        name: `WizBee stop ${Date.now()}`,
        paid: new Date('2999-01-01'),
      })
      .executeTakeFirstOrThrow();
    companyId = Number(company.insertId);
  });

  async function deleteRequests() {
    await db
      .deleteFrom('wizbee_requests')
      .where('user_id', '=', companyId)
      .execute();
  }

  afterAll(async () => {
    await deleteRequests();
    await db.deleteFrom('companies').where('id', '=', companyId).execute();
  });

  beforeEach(async () => {
    mistral.stream.mockReset();
    tools.execute.mockReset();
    await deleteRequests();
  });

  function request(body: object) {
    return {
      body,
      headers: { origin: 'http://localhost' },
      log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      session: { user: { user_id: companyId, bee_id: 1, rank: 1 } },
    } as unknown as FastifyRequest;
  }

  /** Runs a question, and calls `onChunk` for each chunk of the answer. */
  async function ask(
    requestId: string,
    onChunk: (chunk: any) => void = () => {},
  ) {
    const chunks: any[] = [];
    const reply = {
      raw: {
        getHeader: vi.fn(),
        setHeader: vi.fn(),
        end: vi.fn(),
        write: (line: string) => {
          const chunk = JSON.parse(line);
          chunks.push(chunk);
          onChunk(chunk);
        },
      },
    } as unknown as FastifyReply;
    await WizBeeController.askWizBeeStream(
      request({ question: 'Feed hive 1608', requestId }),
      reply,
    );
    return chunks;
  }

  function cancel(requestId: string, beeId = 1) {
    return cancelWizBeeRun(beeId, requestId);
  }

  async function loggedTokens() {
    return await db
      .selectFrom('wizbee_requests')
      // The bee_id 1 can be missing in the test data, so select by company.
      .select(['tokens_input', 'tokens_output'])
      .where('user_id', '=', companyId)
      .execute();
  }

  it('completes the running tool and starts no further step', async () => {
    const requestId = randomUUID();
    mistral.stream.mockImplementation(async () =>
      events(toolEvent('findHives', { q: '1608' })),
    );
    tools.execute.mockImplementation(async () => {
      expect(cancel(requestId)).toBe(true);
      return { hiveId: 117 };
    });

    const chunks = await ask(requestId);

    expect(chunks.map((c) => c.type)).toEqual([
      'tool_call',
      'tool_result',
      'done',
    ]);
    expect(tools.execute).toHaveBeenCalledTimes(1);
    expect(mistral.stream).toHaveBeenCalledTimes(1);
    expect(await loggedTokens()).toEqual([
      { tokens_input: 100, tokens_output: 10 },
    ]);
    // The run is no longer registered.
    expect(cancel(requestId)).toBe(false);
  });

  it('stops a streaming answer and counts estimated tokens', async () => {
    const requestId = randomUUID();
    mistral.stream.mockImplementation(async (_body, { signal }) =>
      hangingEvents(signal, textEvent('A long answer')),
    );

    const chunks = await ask(requestId, (chunk) => {
      if (chunk.type === 'text') cancel(requestId);
    });

    expect(chunks.map((c) => c.type)).toEqual(['text', 'done']);
    const [logged] = await loggedTokens();
    expect(logged.tokens_input).toBeGreaterThan(100);
    expect(logged.tokens_output).toBe(4);
  });

  it('does not run a tool call that arrived before the stop', async () => {
    const requestId = randomUUID();
    mistral.stream.mockImplementation(async (_body, { signal }) =>
      hangingEvents(
        signal,
        toolEvent('createFeed', { hiveIds: [117] }),
        textEvent('Saving'),
      ),
    );

    const chunks = await ask(requestId, (chunk) => {
      if (chunk.type === 'text') cancel(requestId);
    });

    expect(chunks.map((c) => c.type)).toEqual(['text', 'done']);
    expect(tools.execute).not.toHaveBeenCalled();
  });

  it('ignores a cancel request of another account', async () => {
    const requestId = randomUUID();
    mistral.stream.mockImplementation(async () =>
      events(textEvent('Hello'), textEvent(' there', USAGE)),
    );

    const answers: unknown[] = [];
    const chunks = await ask(requestId, (chunk) => {
      if (chunk.type === 'text') answers.push(cancel(requestId, 2));
    });

    expect(answers).toEqual([false, false]);
    expect(chunks.at(-2)).toEqual({ type: 'text', content: ' there' });
  });

  it('counts the tokens of an answer that needs too many steps', async () => {
    mistral.stream.mockImplementation(async () =>
      events(toolEvent('findHives', { q: '1608' })),
    );
    tools.execute.mockResolvedValue({ items: [] });

    const chunks = await ask(randomUUID());

    expect(chunks.at(-2).type).toBe('error');
    expect(await loggedTokens()).toEqual([
      { tokens_input: 1500, tokens_output: 150 },
    ]);
  });

  it('needs a login and a valid request ID on the route', async () => {
    const agent = new TestAgent();
    const path = '/api/v1/wizbee/ask/cancel';
    const anonymous = await agent.request('POST', path, {
      requestId: randomUUID(),
    });
    expect(anonymous.statusCode).toBe(401);

    await agent.request('POST', '/api/v1/auth/login', demoUser);
    const invalid = await agent.request('POST', path, { requestId: 'x' });
    expect(invalid.statusCode).toBe(400);
    const unknown = await agent.request('POST', path, {
      requestId: randomUUID(),
    });
    expect(unknown.statusCode).toBe(200);
    expect(unknown.body).toEqual({ cancelled: false });
  });
});
