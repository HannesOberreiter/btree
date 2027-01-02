import dayjs from 'dayjs';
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
const { deleteUser } =
  await import('../../src/api/modules/account_deletion.module.js');
const { deleteOldChatFeedback } =
  await import('../../src/api/modules/wizbee_feedback.module.js');
const { createWizBeeReport } =
  await import('../../src/api/modules/wizbee_report.module.js');
const { KyselyServer } = await import('../../src/servers/kysely.server.js');
const { WizBeeStats } =
  await import('../../src/services/wizbee.stats.service.js');
const { demoUser, TestAgent } = await import('../utils.js');

const db = KyselyServer.getInstance().db;
const SECRET = 'Hive of Maria Huber';

async function* events(...list: object[]) {
  yield* list;
}

function textEvent(content: string) {
  return { data: { choices: [{ delta: { content }, finishReason: 'stop' }] } };
}

function toolEvent(name: string, args: object) {
  const call = {
    index: 0,
    id: 'abcdefghi',
    function: { name, arguments: JSON.stringify(args) },
  };
  return {
    data: {
      choices: [{ delta: { toolCalls: [call] }, finishReason: 'tool_calls' }],
    },
  };
}

async function stats() {
  return await db
    .selectFrom('wizbee_daily_stats')
    .select(['metric', 'topic', 'language', 'detail', 'total'])
    .orderBy('metric')
    .orderBy('detail')
    .execute();
}

beforeEach(async () => {
  mistral.stream.mockReset();
  tools.execute.mockReset();
  await db.deleteFrom('wizbee_daily_stats').execute();
  await db.deleteFrom('wizbee_feedback').execute();
});

afterAll(async () => {
  await db.deleteFrom('wizbee_daily_stats').execute();
  await db.deleteFrom('wizbee_feedback').execute();
});

describe('WizBee topic', () => {
  const topicOf = (...calls: [string, object?][]) => {
    const collected = new WizBeeStats();
    for (const [toolName, toolInput] of calls) {
      collected.add({ type: 'tool_call', toolName, toolInput });
    }
    return collected.topic;
  };

  it('prefers the task over the lookups before and after it', () => {
    expect(topicOf()).toBe('other');
    expect(topicOf(['fetchOptions'])).toBe('other');
    expect(topicOf(['btreeDocumentation'])).toBe('docs');
    expect(topicOf(['btreeDocumentation'], ['findHives'])).toBe('hive');
    expect(
      topicOf(['findHives'], ['createFeed'], ['findHives'], ['fetchOptions']),
    ).toBe('feeding');
    expect(topicOf(['fetchTasks', { task: 'treatment' }])).toBe('treatment');
    expect(topicOf(['constructor'])).toBe('other');
  });
});

describe('WizBee statistics', () => {
  let companyId = 0;

  beforeAll(async () => {
    const company = await db
      .insertInto('companies')
      .values({
        name: `WizBee feedback ${Date.now()}`,
        paid: new Date('2999-01-01'),
      })
      .executeTakeFirstOrThrow();
    companyId = Number(company.insertId);
  });

  afterAll(async () => {
    await db
      .deleteFrom('wizbee_requests')
      .where('user_id', '=', companyId)
      .execute();
    await db.deleteFrom('companies').where('id', '=', companyId).execute();
  });

  async function ask() {
    const chunks: any[] = [];
    await WizBeeController.askWizBeeStream(
      {
        body: { question: SECRET },
        headers: { origin: 'http://localhost' },
        log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        session: { user: { user_id: companyId, bee_id: 1, rank: 1 } },
      } as unknown as FastifyRequest,
      {
        raw: {
          getHeader: vi.fn(),
          setHeader: vi.fn(),
          end: vi.fn(),
          write: (line: string) => chunks.push(JSON.parse(line)),
        },
      } as unknown as FastifyReply,
    );
    return chunks;
  }

  it('counts topic, result and tool errors without text of the chat', async () => {
    mistral.stream
      .mockResolvedValueOnce(events(toolEvent('createFeed', { note: SECRET })))
      .mockResolvedValueOnce(events(toolEvent(SECRET, {})))
      .mockResolvedValueOnce(events(textEvent(SECRET)));
    tools.execute
      .mockResolvedValueOnce({
        ok: false,
        error: { code: 'not_found', status: 404, message: SECRET },
      })
      .mockResolvedValueOnce({ ok: false, error: { code: SECRET } });

    const chunks = await ask();

    expect(chunks.at(-1)).toMatchObject({ type: 'done', topic: 'feeding' });
    const base = { topic: 'feeding', language: 'en', total: 1 };
    expect(await stats()).toEqual([
      { ...base, metric: 'answer', detail: 'ok' },
      { ...base, metric: 'tool_error', detail: 'createFeed:not_found' },
      { ...base, metric: 'tool_error', detail: 'unknown:unknown_error' },
    ]);
  });

  it('stores no user, company or exact time', async () => {
    mistral.stream.mockResolvedValue(events(textEvent('Hello')));
    await ask();

    const row = await db
      .selectFrom('wizbee_daily_stats')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(Object.keys(row).sort()).toEqual([
      'day',
      'detail',
      'id',
      'language',
      'metric',
      'topic',
      'total',
    ]);
  });

  it('adds up the same result and counts missing docs', async () => {
    mistral.stream.mockImplementation(async () => events(textEvent('Hello')));
    // The word "offline" loads the documentation before the first step.
    tools.execute.mockResolvedValue({ documentation: '', noMatch: true });
    await ask();
    await ask();
    mistral.stream.mockImplementation(async () =>
      events(toolEvent('btreeDocumentation', { query: SECRET })),
    );
    const chunks = await ask();

    expect(chunks.at(-2)).toMatchObject({ errorCode: 'too_many_steps' });
    expect(
      (await stats()).map((row) => [
        row.metric,
        row.topic,
        row.detail,
        row.total,
      ]),
    ).toEqual([
      ['answer', 'other', 'ok', 2],
      ['answer', 'docs', 'too_many_steps', 1],
      ['docs_missing', 'docs', '', 1],
    ]);
  });
});

describe('WizBee feedback routes', () => {
  const agent = new TestAgent();
  const chat = {
    topic: 'queen',
    comment: '  The year is wrong.  ',
    messages: [
      { role: 'user', content: 'Which queens are from 2024?' },
      { role: 'tool', content: 'listQueens' },
      { role: 'model', content: 'None.' },
    ],
  };

  beforeAll(async () => {
    await agent.request('POST', '/api/v1/auth/login', demoUser);
  });

  it('needs a login', async () => {
    const anonymous = new TestAgent();
    for (const path of ['feedback', 'feedback/chat']) {
      const res = await anonymous.request('POST', `/api/v1/wizbee/${path}`, {
        ...chat,
        rating: 'up',
      });
      expect(res.statusCode).toBe(401);
    }
  });

  it('counts a rating and stores no chat with it', async () => {
    const res = await agent.request('POST', '/api/v1/wizbee/feedback', {
      rating: 'down',
      topic: 'queen',
      messages: chat.messages,
    });

    expect(res.statusCode).toBe(200);
    expect(await stats()).toEqual([
      {
        metric: 'feedback',
        topic: 'queen',
        language: 'en',
        detail: 'down',
        total: 1,
      },
    ]);
    expect(
      await db.selectFrom('wizbee_feedback').selectAll().execute(),
    ).toEqual([]);
  });

  it('rejects unknown topics and ratings', async () => {
    for (const body of [
      { rating: 'up', topic: SECRET },
      { rating: SECRET, topic: 'queen' },
    ]) {
      const res = await agent.request('POST', '/api/v1/wizbee/feedback', body);
      expect(res.statusCode).toBe(400);
    }
    expect(await stats()).toEqual([]);
  });

  it('stores a sent chat, and only the fields that the app shows', async () => {
    const res = await agent.request('POST', '/api/v1/wizbee/feedback/chat', {
      ...chat,
      messages: chat.messages.map((m) => ({ ...m, toolOutput: SECRET })),
    });

    expect(res.statusCode).toBe(200);
    const row = await db
      .selectFrom('wizbee_feedback')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(row).toMatchObject({
      topic: 'queen',
      language: 'en',
      comment: 'The year is wrong.',
    });
    const messages =
      typeof row.messages === 'string'
        ? JSON.parse(row.messages)
        : row.messages;
    expect(messages).toEqual(chat.messages);
  });

  it('limits the chats per day', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 21; i++) {
      const res = await agent.request(
        'POST',
        '/api/v1/wizbee/feedback/chat',
        chat,
      );
      codes.push(res.statusCode);
    }
    expect(codes.slice(0, 20)).toEqual(Array.from({ length: 20 }, () => 200));
    expect(codes[20]).toBe(429);
  });
});

describe('WizBee feedback deletion and report', () => {
  async function createSender() {
    const unique = `${Date.now()}-${Math.random()}`;
    const bee = await db
      .insertInto('bees')
      .values({ email: `${unique}@example.com`, password: 'x', salt: 'x' })
      .executeTakeFirstOrThrow();
    const company = await db
      .insertInto('companies')
      .values({ name: unique })
      .executeTakeFirstOrThrow();
    const ids = {
      bee_id: Number(bee.insertId),
      user_id: Number(company.insertId),
    };
    await db
      .insertInto('company_bee')
      .values({ ...ids, rank: 1 })
      .execute();
    return ids;
  }

  async function insertChat(
    ids: { bee_id: number; user_id: number },
    createdAt: Date,
  ) {
    await db
      .insertInto('wizbee_feedback')
      .values({
        ...ids,
        topic: 'queen',
        language: 'de',
        comment: SECRET,
        messages: JSON.stringify([{ role: 'user', content: 'Question' }]),
        created_at: createdAt,
      })
      .execute();
  }

  const chatCount = async () =>
    (await db.selectFrom('wizbee_feedback').select('id').execute()).length;

  it('deletes the sent chats together with the account', async () => {
    const ids = await createSender();
    await insertChat(ids, new Date());
    expect(await chatCount()).toBe(1);

    await deleteUser(db, ids.bee_id);

    expect(await chatCount()).toBe(0);
    await db.deleteFrom('companies').where('id', '=', ids.user_id).execute();
  });

  it('deletes sent chats after 12 months', async () => {
    const ids = await createSender();
    await insertChat(ids, dayjs().subtract(13, 'month').toDate());
    await insertChat(ids, dayjs().subtract(11, 'month').toDate());

    expect(await deleteOldChatFeedback(db)).toMatchObject({ deleted: 1 });

    expect(await chatCount()).toBe(1);
    await deleteUser(db, ids.bee_id);
    await db.deleteFrom('companies').where('id', '=', ids.user_id).execute();
  });

  it('creates the report of one month', async () => {
    const insert = (day: string, metric: string, detail: string, total = 1) =>
      db
        .insertInto('wizbee_daily_stats')
        .values({
          day: new Date(`${day}T12:00:00`),
          metric,
          topic: 'queen',
          language: 'de',
          detail,
          total,
        })
        .execute();
    await insert('2026-02-01', 'answer', 'ok', 5);
    await insert('2026-02-28', 'answer', 'timeout', 3);
    await insert('2026-02-28', 'answer', 'stopped', 2);
    await insert('2026-02-10', 'tool_error', 'patchQueen:not_found', 4);
    await insert('2026-02-10', 'feedback', 'down', 2);
    await insert('2026-01-31', 'answer', 'ok', 50);
    await insert('2026-03-01', 'answer', 'ok', 50);
    const ids = await createSender();
    await insertChat(ids, new Date('2026-02-15T12:00:00'));

    const report = await createWizBeeReport(db, '2026-02', {
      withChats: false,
    });
    const withChats = await createWizBeeReport(db, '2026-02', {
      withChats: true,
    });

    expect(report).toContain('| queen | 10 | 30% | 20% | 4 | 0 | 0 | 2 |');
    expect(report).toContain('| patchQueen:not_found | 4 |');
    expect(report).toContain('1 (show: --chats)');
    expect(report).not.toContain(SECRET);
    expect(withChats).toContain(`Comment: ${SECRET}`);
    expect(withChats).toContain('**user:** Question');
    await deleteUser(db, ids.bee_id);
    await db.deleteFrom('companies').where('id', '=', ids.user_id).execute();
  });
});
