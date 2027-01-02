import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';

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
const { leaveCompany, removeCompanyUser } =
  await import('../../src/api/modules/company_user.module.js');
const { cleanupDatabase } =
  await import('../../src/api/modules/maintenance.module.js');
const {
  AnswerRecorder,
  deleteChat,
  getChat,
  listChats,
  saveAnswer,
  saveQuestion,
} = await import('../../src/api/modules/wizbee_chat.module.js');
const { KyselyServer } = await import('../../src/servers/kysely.server.js');
const {
  cancelChatRuns,
  cancelWizBeeRun,
  finishWizBeeRun,
  registerWizBeeRun,
  runningRequestId,
  waitForTurn,
} = await import('../../src/services/wizbee.run.service.js');
const { demoUser, TestAgent } = await import('../utils.js');

const db = KyselyServer.getInstance().db;

async function* events(...list: object[]) {
  yield* list;
}

const textEvent = (content: string) => ({
  data: { choices: [{ delta: { content }, finishReason: 'stop' }] },
});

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

interface Owner {
  beeId: number;
  companyId: number;
}

async function createCompany(beeId: number): Promise<Owner> {
  const company = await db
    .insertInto('companies')
    .values({
      name: randomUUID(),
      paid: new Date('2999-01-01'),
    })
    .executeTakeFirstOrThrow();
  const companyId = Number(company.insertId);
  await db
    .insertInto('company_bee')
    .values({ bee_id: beeId, user_id: companyId, rank: 1 })
    .execute();
  return { beeId, companyId };
}

async function createOwner(): Promise<Owner> {
  const bee = await db
    .insertInto('bees')
    .values({ email: `${randomUUID()}@example.com`, password: 'x', salt: 'x' })
    .executeTakeFirstOrThrow();
  return await createCompany(Number(bee.insertId));
}

const chatCount = async (owner: Owner) => (await listChats(db, owner)).length;

let owner: Owner;
const companies: number[] = [];
const bees: number[] = [];

async function newOwner() {
  const created = await createOwner();
  companies.push(created.companyId);
  bees.push(created.beeId);
  return created;
}

beforeAll(async () => {
  owner = await newOwner();
});

beforeEach(() => {
  mistral.stream.mockReset();
  tools.execute.mockReset();
});

afterAll(async () => {
  await db
    .deleteFrom('wizbee_requests')
    .where('user_id', 'in', companies)
    .execute();
  await db
    .deleteFrom('company_bee')
    .where('user_id', 'in', companies)
    .execute();
  await db.deleteFrom('companies').where('id', 'in', companies).execute();
  await db.deleteFrom('bees').where('id', 'in', bees).execute();
});

describe('WizBee chat of an answer', () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  async function ask(
    body: object,
    onChunk: (chunk: any) => void | Promise<void> = () => {},
  ) {
    const pending: Promise<void>[] = [];
    await WizBeeController.askWizBeeStream(
      {
        body,
        headers: { origin: 'http://localhost' },
        log,
        session: {
          user: { user_id: owner.companyId, bee_id: owner.beeId, rank: 1 },
        },
      } as unknown as FastifyRequest,
      {
        raw: {
          getHeader: vi.fn(),
          setHeader: vi.fn(),
          end: vi.fn(),
          write: (line: string) => {
            pending.push(Promise.resolve(onChunk(JSON.parse(line))));
          },
        },
        type: () => ({ send: vi.fn() }),
      } as unknown as FastifyReply,
    );
    await Promise.all(pending);
  }

  it('saves the turn and continues from the saved chat', async () => {
    const chatId = randomUUID();
    mistral.stream
      .mockResolvedValueOnce(events(toolEvent('findHives', { q: '1608' })))
      .mockResolvedValueOnce(
        events(textEvent('Feed hive '), textEvent('1608?')),
      );
    tools.execute.mockResolvedValue({ hiveId: 117 });
    await ask({ chatId, question: '  Feed\nhive 1608  ' });

    const saved = await getChat(db, owner, chatId);
    expect(saved.title).toBe('Feed hive 1608');
    expect(Math.abs(saved.lastActivity - Date.now() / 1000)).toBeLessThan(60);
    expect(saved.messages).toEqual([
      { role: 'user', content: '  Feed\nhive 1608  ' },
      {
        role: 'tool',
        content: 'findHives',
        toolName: 'findHives',
        toolInput: '{"q":"1608"}',
        toolOutput: '{"hiveId":117}',
        toolDone: true,
      },
      { role: 'model', content: 'Feed hive 1608?' },
    ]);

    // Another device knows nothing of the turn, the saved chat wins.
    mistral.stream.mockReset().mockResolvedValueOnce(events(textEvent('Done')));
    await ask({ chatId, question: 'Yes', history: [] });
    const sent = mistral.stream.mock.calls[0][0].messages;
    expect(sent.map((m: any) => m.role)).toEqual([
      'system',
      'user',
      'assistant',
      'tool',
      'assistant',
      'user',
    ]);
    expect(sent[3].content).toBe('{"hiveId":117}');
    expect((await getChat(db, owner, chatId)).messages).toHaveLength(5);
    expect(await chatCount(owner)).toBe(1);
  });

  it('shows the running answer and saves a stopped one', async () => {
    const chatId = randomUUID();
    const requestId = randomUUID();
    mistral.stream.mockImplementation(async (_body, { signal }) =>
      (async function* () {
        yield textEvent('The first half');
        await new Promise((_resolve, reject) => {
          const abort = () => reject(new DOMException('Aborted', 'AbortError'));
          if (signal.aborted) abort();
          signal.addEventListener('abort', abort);
        });
      })(),
    );

    await ask({ chatId, requestId, question: 'Hello' }, async (chunk) => {
      if (chunk.type !== 'text') return;
      // A reader during the answer sees the question and can stop the answer.
      expect(runningRequestId(owner.beeId, chatId)).toBe(requestId);
      expect((await getChat(db, owner, chatId)).messages).toHaveLength(1);
      cancelWizBeeRun(owner.beeId, requestId);
    });

    expect(runningRequestId(owner.beeId, chatId)).toBeNull();
    expect((await getChat(db, owner, chatId)).messages).toEqual([
      { role: 'user', content: 'Hello', requestId },
      { role: 'model', content: 'The first half' },
    ]);
  });

  it('answers a second question after the first one, or not when stopped', async () => {
    const chatId = randomUUID();
    let finishFirst = () => {};
    const firstAnswer = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    mistral.stream
      .mockResolvedValueOnce(
        (async function* () {
          await firstAnswer;
          yield textEvent('Answer 1');
        })(),
      )
      .mockResolvedValueOnce(events(textEvent('Answer 2')));

    const first = ask({ chatId, question: 'Question 1' });
    const second = ask({ chatId, question: 'Question 2' });
    const stoppedId = randomUUID();
    const stopped = ask({
      chatId,
      requestId: stoppedId,
      question: 'Question 3',
    });
    expect(cancelWizBeeRun(owner.beeId, stoppedId)).toBe(true);
    await stopped;
    finishFirst();
    await Promise.all([first, second]);

    expect(
      (await getChat(db, owner, chatId)).messages.map((m) => m.content),
    ).toEqual(['Question 1', 'Answer 1', 'Question 2', 'Answer 2']);
    expect(mistral.stream).toHaveBeenCalledTimes(2);
  });

  it('keeps a chat deleted with a running answer and a waiting question', async () => {
    const chatId = randomUUID();
    mistral.stream.mockImplementation(async (_body, { signal }) =>
      (async function* () {
        yield textEvent('The first half');
        await new Promise((_resolve, reject) => {
          const abort = () => reject(new DOMException('Aborted', 'AbortError'));
          if (signal.aborted) abort();
          signal.addEventListener('abort', abort);
        });
      })(),
    );
    const waiting: Promise<void>[] = [];
    await ask({ chatId, question: 'Question 1' }, async (chunk) => {
      if (chunk.type !== 'text') return;
      waiting.push(ask({ chatId, question: 'Question 2' }));
      expect(await deleteChat(db, owner, chatId)).toBe(true);
    });
    await Promise.all(waiting);

    expect(waiting).toHaveLength(1);
    expect(mistral.stream).toHaveBeenCalledTimes(1);
    await expect(getChat(db, owner, chatId)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('saves the request ID of a question', async () => {
    const [chatId, requestId] = [randomUUID(), randomUUID()];
    mistral.stream.mockResolvedValueOnce(events(textEvent('Hello')));
    await ask({ chatId, requestId, question: 'Yes' });
    expect((await getChat(db, owner, chatId)).messages[0]).toEqual({
      role: 'user',
      content: 'Yes',
      requestId,
    });
  });

  it('saves the spoken summary with the answer', () => {
    const recorder = new AnswerRecorder();
    recorder.add({ type: 'text', content: 'You have 3 hives.' });
    recorder.add({ type: 'speech', content: 'Three hives.' });
    expect(recorder.messages).toEqual([
      { role: 'model', content: 'You have 3 hives.', speech: 'Three hives.' },
    ]);
  });

  it('keeps a chat deleted that is deleted during the answer', async () => {
    const chatId = randomUUID();
    mistral.stream.mockResolvedValueOnce(
      (async function* () {
        await deleteChat(db, owner, chatId);
        yield textEvent('Hello');
      })(),
    );
    await ask({ chatId, question: 'Hello' });

    await expect(getChat(db, owner, chatId)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('saves no chat for an old client, and no question in the usage', async () => {
    const before = await chatCount(owner);
    mistral.stream.mockResolvedValueOnce(events(textEvent('Hello')));
    await ask({ question: 'Secret question' });

    expect(await chatCount(owner)).toBe(before);
    const requests = await db
      .selectFrom('wizbee_requests')
      .select('user_request')
      .where('user_id', '=', owner.companyId)
      .execute();
    expect(requests.length).toBeGreaterThan(0);
    for (const row of requests) expect(row.user_request).toBeNull();
  });

  it('logs no text of the chat when the database fails', async () => {
    log.error.mockReset();
    const insert = vi.spyOn(db, 'insertInto').mockImplementation(() => {
      throw Object.assign(new Error('Secret question'), {
        code: 'ER_TEST',
        sql: "INSERT ... 'Secret question'",
      });
    });
    await expect(
      ask({ chatId: randomUUID(), question: 'Secret question' }),
    ).rejects.toMatchObject({ statusCode: 500 });
    insert.mockRestore();

    expect(log.error).toHaveBeenCalledWith(
      { code: 'ER_TEST' },
      expect.any(String),
    );
    expect(inspect(log.error.mock.calls, { depth: 10 })).not.toContain(
      'Secret',
    );
  });
});

describe('WizBee turns in one chat', () => {
  const register = (requestId: string, chatId: string, beeId = owner.beeId) => {
    const controller = new AbortController();
    registerWizBeeRun(beeId, requestId, controller, chatId);
    return controller;
  };

  it('runs the waiting questions one after the other', async () => {
    const chatId = randomUUID();
    const order: string[] = [];
    const turn = async (id: string) => {
      register(id, chatId);
      expect(await waitForTurn(owner.beeId, id)).toBe('ready');
      expect(runningRequestId(owner.beeId, chatId)).toBe(id);
      order.push(`start ${id}`);
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      order.push(`end ${id}`);
      finishWizBeeRun(owner.beeId, id);
    };
    await Promise.all([turn('a'), turn('b'), turn('c')]);

    expect(order).toEqual([
      'start a',
      'end a',
      'start b',
      'end b',
      'start c',
      'end c',
    ]);
  });

  it('stops a waiting question, and gives up after the time limit', async () => {
    const chatId = randomUUID();
    register('first', chatId);
    register('second', chatId);
    expect(await waitForTurn(owner.beeId, 'second', 20)).toBe('busy');

    const waiting = waitForTurn(owner.beeId, 'second', 5_000);
    expect(cancelWizBeeRun(owner.beeId, 'second')).toBe(true);
    expect(await waiting).toBe('stopped');
    finishWizBeeRun(owner.beeId, 'first');
    finishWizBeeRun(owner.beeId, 'second');
  });

  it('does not wait for another account with the same chat ID', async () => {
    const chatId = randomUUID();
    const first = register('first', chatId);
    register('other', chatId, owner.beeId + 1);
    expect(await waitForTurn(owner.beeId + 1, 'other', 20)).toBe('ready');
    cancelChatRuns(owner.beeId + 1, chatId);
    expect(first.signal.aborted).toBe(false);
    finishWizBeeRun(owner.beeId, 'first');
    finishWizBeeRun(owner.beeId + 1, 'other');
  });
});

describe('WizBee chat storage', () => {
  it('keeps text that looks like JSON', async () => {
    const chatId = randomUUID();
    await saveQuestion(db, owner, chatId, '[1, 2]', []);
    await saveAnswer(db, owner, chatId, [
      { role: 'model', content: '{"a": "1"}' },
    ]);

    const [listed] = await listChats(db, owner);
    expect(listed).toMatchObject({ id: chatId, title: '[1, 2]' });
    expect((await getChat(db, owner, chatId)).messages).toEqual([
      { role: 'user', content: '[1, 2]' },
      { role: 'model', content: '{"a": "1"}' },
    ]);
  });

  it('cuts a long title, also with emojis', async () => {
    const chatId = randomUUID();
    await saveQuestion(db, owner, chatId, '🐝'.repeat(100), []);
    expect((await getChat(db, owner, chatId)).title).toBe('🐝'.repeat(80));
  });

  it('shortens large tool results once', async () => {
    const chatId = randomUUID();
    await saveQuestion(db, owner, chatId, 'Show all', []);
    await saveAnswer(db, owner, chatId, [
      { role: 'tool', content: 'fetchTasks', toolOutput: 'x'.repeat(50_000) },
    ]);
    const first = (await getChat(db, owner, chatId)).messages[1].toolOutput!;
    await saveAnswer(db, owner, chatId, [{ role: 'model', content: 'Done' }]);
    const second = (await getChat(db, owner, chatId)).messages[1].toolOutput!;

    expect(first.length).toBeLessThan(8_200);
    expect(second).toBe(first);
  });

  it('keeps the chats of each account and company apart', async () => {
    const chatId = randomUUID();
    const stranger = await newOwner();
    const otherCompany = await createCompany(owner.beeId);
    companies.push(otherCompany.companyId);
    await saveQuestion(db, owner, chatId, 'Private', []);

    for (const other of [stranger, otherCompany]) {
      expect(await listChats(db, other)).toEqual([]);
      await expect(getChat(db, other, chatId)).rejects.toMatchObject({
        statusCode: 404,
      });
      expect(await deleteChat(db, other, chatId)).toBe(false);
      await saveAnswer(db, other, chatId, [{ role: 'model', content: 'No' }]);
      // The same ID makes an own chat and shows nothing of the other one.
      expect(await saveQuestion(db, other, chatId, 'Mine', [])).toEqual([]);
      expect((await getChat(db, other, chatId)).messages).toEqual([
        { role: 'user', content: 'Mine' },
      ]);
    }
    expect((await getChat(db, owner, chatId)).messages).toEqual([
      { role: 'user', content: 'Private' },
    ]);
  });
});

describe('WizBee chat deletion', () => {
  it('deletes the chats with the account', async () => {
    const leaving = await newOwner();
    await saveQuestion(db, leaving, randomUUID(), 'Hello', []);
    await deleteUser(db, leaving.beeId);
    expect(await chatCount(leaving)).toBe(0);
  });

  it.each([
    ['leaves', (o: Owner) => leaveCompany(db, o.beeId, o.companyId)],
    ['is removed', (o: Owner) => removeCompanyUser(db, o.companyId, o.beeId)],
  ])(
    'deletes only the chats of this company when a member %s',
    async (_, leave) => {
      const member = await newOwner();
      const second = await createCompany(member.beeId);
      companies.push(second.companyId);
      await db
        .insertInto('company_bee')
        .values({ bee_id: owner.beeId, user_id: member.companyId, rank: 1 })
        .execute();
      const colleague = { ...member, beeId: owner.beeId };
      for (const chats of [member, second, colleague]) {
        await saveQuestion(db, chats, randomUUID(), 'Hello', []);
      }

      await leave(member);

      expect(await chatCount(member)).toBe(0);
      expect(await chatCount(second)).toBe(1);
      expect(await chatCount(colleague)).toBe(1);
    },
  );

  it('deletes a chat 12 months after the last activity', async () => {
    const old = await newOwner();
    const [expired, kept] = [randomUUID(), randomUUID()];
    for (const [chatId, months] of [
      [expired, 13],
      [kept, 11],
    ] as const) {
      await saveQuestion(db, old, chatId, 'Hello', []);
      await db
        .withoutPlugins()
        .updateTable('wizbee_chats')
        .set({ last_activity: dayjs().subtract(months, 'month').toDate() })
        .where('uuid', '=', chatId)
        .execute();
    }

    // A chat that stayed without a membership.
    const left = { ...old, companyId: owner.companyId };
    await saveQuestion(db, left, randomUUID(), 'Hello', []);

    await cleanupDatabase(db);

    expect(await chatCount(left)).toBe(0);
    expect((await listChats(db, old)).map((chat) => chat.id)).toEqual([kept]);
  });
});

describe('WizBee chat routes', () => {
  const path = '/api/v1/wizbee/chats';
  const agent = new TestAgent();
  const login = { beeId: 0, companyId: 0 };

  beforeAll(async () => {
    await agent.request('POST', '/api/v1/auth/login', demoUser);
    const bee = await db
      .selectFrom('bees')
      .select(['id', 'saved_company'])
      .where('email', '=', demoUser.email)
      .executeTakeFirstOrThrow();
    login.beeId = bee.id;
    login.companyId = bee.saved_company!;
  });

  it('needs a login', async () => {
    const anonymous = new TestAgent();
    const one = `${path}/${randomUUID()}`;
    expect((await anonymous.request('GET', path)).statusCode).toBe(401);
    expect((await anonymous.request('GET', one)).statusCode).toBe(401);
    expect((await anonymous.request('DELETE', one, {})).statusCode).toBe(401);
  });

  it('lists, reads and deletes only own chats', async () => {
    const [mine, foreign] = [randomUUID(), randomUUID()];
    await saveQuestion(db, login, mine, 'My question', []);
    await saveQuestion(db, owner, foreign, 'Private', []);

    const list = await agent.request('GET', path);
    expect(list.statusCode).toBe(200);
    expect(list.body).toEqual([
      { id: mine, title: 'My question', lastActivity: expect.any(Number) },
    ]);

    const chat = await agent.request('GET', `${path}/${mine}`);
    expect(chat.body).toMatchObject({
      id: mine,
      runningRequestId: null,
      messages: [{ role: 'user', content: 'My question' }],
    });

    expect((await agent.request('GET', `${path}/${foreign}`)).statusCode).toBe(
      404,
    );
    const denied = await agent.request('DELETE', `${path}/${foreign}`, {});
    expect(denied.body).toEqual({ deleted: false });
    expect((await getChat(db, owner, foreign)).title).toBe('Private');

    const deleted = await agent.request('DELETE', `${path}/${mine}`, {});
    expect(deleted.body).toEqual({ deleted: true });
    expect((await agent.request('GET', path)).body).toEqual([]);
  });
});
