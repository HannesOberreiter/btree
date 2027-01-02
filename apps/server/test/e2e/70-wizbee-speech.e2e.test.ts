/**
 * WizBee voice output: the `<spoken>` tag of the model becomes a `speech`
 * chunk, and /v1/wizbee/speech turns its text into audio on the budget.
 */
import { Buffer } from 'node:buffer';

import type { Knex } from 'knex';
import knex from 'knex';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import WizBeeController, {
  calculateSpeechCost,
} from '../../src/api/controllers/wizbee.controller.js';
import { knexConfig, mistralAI } from '../../src/config/environment.config.js';
import type { StreamChunk } from '../../src/services/wizbee.service.js';
import { WizBeeAI } from '../../src/services/wizbee.service.js';
import {
  SPEECH_MAX_CHARS,
  type SpeechLanguage,
  speechText,
  SpokenFilter,
} from '../../src/services/wizbee.speech.service.js';
import type { TestAgent } from '../utils.js';
import { createAuthenticatedAgent, demoUser, doRequest } from '../utils.js';

const mistral = vi.hoisted(() => ({ stream: vi.fn(), speech: vi.fn() }));
vi.mock('@mistralai/mistralai', () => ({
  Mistral: class {
    chat = { stream: mistral.stream };
    audio = { speech: { complete: mistral.speech }, transcriptions: {} };
  },
}));

function filter(deltas: string[]) {
  const spokenFilter = new SpokenFilter();
  const visible = deltas.map((delta) => spokenFilter.push(delta));
  visible.push(spokenFilter.flush());
  return { visible: visible.join(''), spoken: spokenFilter.spoken };
}

describe('SpokenFilter', () => {
  const answer = '<spoken>Drei Völker.</spoken>\n\n- Volk: 1608\n- a < b';

  it('separates the tag for every split into two deltas', () => {
    for (let i = 0; i <= answer.length; i++) {
      const result = filter([answer.slice(0, i), answer.slice(i)]);
      expect(result.spoken).toBe('Drei Völker.');
      expect(result.visible).toBe('- Volk: 1608\n- a < b');
    }
  });

  it('separates the tag when each delta is one character', () => {
    const result = filter([...answer]);
    expect(result.spoken).toBe('Drei Völker.');
    expect(result.visible).toBe('- Volk: 1608\n- a < b');
  });

  it('keeps an answer without a tag', () => {
    const result = filter(['Hallo <', 'b>du</b> <spo']);
    expect(result.spoken).toBe('');
    expect(result.visible).toBe('Hallo <b>du</b> <spo');
  });

  it('shows the text of a tag that never closes, without the tag', () => {
    const result = filter(['<spoken>Three hives.', ' Details</spo']);
    expect(result.spoken).toBe('');
    expect(result.visible).toBe('Three hives. Details');
  });

  it('shows the spoken text when the answer has nothing else', () => {
    expect(filter(['<spoken>Three hives.</spoken>\n']).visible).toBe(
      'Three hives.',
    );
  });
});

describe('speechText', () => {
  it('uses the text of the tag', () => {
    expect(speechText('Kurz.', 'Lang. Länger.')).toBe('Kurz.');
  });

  it('falls back to the first sentence without Markdown', () => {
    expect(
      speechText('', '**Volk 12** wurde am 3. März [gefüttert](/x).\n- Mehr'),
    ).toBe('Volk 12 wurde am 3. März gefüttert.');
  });

  it('reads the complete answer when it asks a question', () => {
    expect(
      speechText(
        '',
        'I will create:\n- Hive: 1608\n- Amount: 3 kg\n\nProceed?',
      ),
    ).toBe('I will create: Hive: 1608. Amount: 3 kg. Proceed?');
  });

  it('limits the length at a word', () => {
    const text = speechText('word '.repeat(200).trim(), '');
    expect(text.length).toBeLessThanOrEqual(SPEECH_MAX_CHARS);
    expect(text.endsWith('word')).toBe(true);
  });
});

describe('WizBee voice output', () => {
  let db: Knex;
  let agent: TestAgent;
  let beeId: number;
  let companyId: number;
  let savedCompany: number | null;

  beforeAll(async () => {
    db = knex(knexConfig);
    const bee = await db('bees')
      .where('email', demoUser.email)
      .first('id', 'saved_company');
    beeId = bee.id;
    savedCompany = bee.saved_company;
    [companyId] = await db('companies').insert({
      name: `WizBeeSpeech${Date.now()}`,
    });
    await db('company_bee').insert({
      bee_id: beeId,
      user_id: companyId,
      rank: 1,
    });
    agent = await createAuthenticatedAgent();
    await selectCompany();
  });

  afterAll(async () => {
    await db('bees').where('id', beeId).update({ saved_company: savedCompany });
    await db('wizbee_requests').where('user_id', companyId).del();
    await db('companies').where('id', companyId).del();
    await db.destroy();
  });

  beforeEach(async () => {
    vi.resetAllMocks();
    await db('wizbee_requests').where('user_id', companyId).del();
    await db('companies').where('id', companyId).update({ paid: '2999-01-01' });
    await setRank(1);
  });

  const setRank = (rank: number) =>
    db('company_bee')
      .where({ bee_id: beeId, user_id: companyId })
      .update({ rank });

  /** The session keeps the rank, so select the company again after a change. */
  async function selectCompany() {
    const res = await doRequest(
      agent,
      'patch',
      '/api/v1/user/company',
      null,
      null,
      { saved_company: companyId },
    );
    expect(res.statusCode).toBe(200);
  }

  const post = (body: unknown) =>
    doRequest(agent, 'post', '/api/v1/wizbee/speech', null, null, body);

  const body = { text: 'Drei Völker.', language: 'de' };

  describe('POST /v1/wizbee/speech', () => {
    it('401 - without a session', async () => {
      const res = await doRequest(
        new (agent.constructor as new () => TestAgent)(),
        'post',
        '/api/v1/wizbee/speech',
        null,
        null,
        body,
      );
      expect(res.statusCode).toBe(401);
    });

    it('400 - invalid text or language', async () => {
      const invalid = [
        { ...body, text: ' ' },
        { ...body, text: 'a'.repeat(SPEECH_MAX_CHARS + 1) },
        { ...body, language: 'es' },
      ];
      for (const payload of invalid) {
        expect((await post(payload)).statusCode).toBe(400);
      }
    });

    it('402 - without Premium', async () => {
      await db('companies')
        .where('id', companyId)
        .update({ paid: '2000-01-01' });
      expect((await post(body)).statusCode).toBe(402);
    });

    it('429 - budget used up', async () => {
      await db('wizbee_requests').insert({
        user_id: companyId,
        bee_id: beeId,
        tokens_input: 0,
        tokens_output: 0,
        cost_eur: mistralAI.monthlyBudgetEUR,
        user_request: 'speech test',
        request_time: new Date(),
      });
      expect((await post(body)).statusCode).toBe(429);
    });

    it('403 - read-only member', async () => {
      await setRank(3);
      await selectCompany();
      expect((await post(body)).statusCode).toBe(403);
      await setRank(1);
      await selectCompany();
    });
  });

  describe('speech controller', () => {
    const call = () => {
      const reply = {
        contentType: '',
        type(value: string) {
          this.contentType = value;
          return this;
        },
        send: (payload: unknown) => payload,
      };
      const req = {
        session: { user: { user_id: companyId, bee_id: beeId, rank: 1 } },
        body,
        log: { error: vi.fn() },
      };
      return {
        reply,
        result: WizBeeController.speakWizBeeText(req as never, reply as never),
      };
    };
    const costs = () =>
      db('wizbee_requests')
        .where('user_id', companyId)
        .select('cost_eur', 'user_request');

    it('returns the MP3 and charges the characters', async () => {
      mistral.speech.mockResolvedValue({
        audioData: Buffer.from('mp3').toString('base64'),
      });
      const { reply, result } = call();

      expect(String(await result)).toBe('mp3');
      expect(reply.contentType).toBe('audio/mpeg');
      expect(mistral.speech.mock.calls[0][0]).toMatchObject({
        model: 'voxtral-mini-tts-3-1',
        input: body.text,
        voiceId: 'voice_481',
      });
      const rows = await costs();
      expect(rows).toHaveLength(1);
      // The text is not stored.
      expect(rows[0].user_request).toBeNull();
      expect(Number(rows[0].cost_eur)).toBeCloseTo(
        calculateSpeechCost(body.text),
        5,
      );
    });

    it('502 - and no charge when Mistral fails', async () => {
      mistral.speech.mockRejectedValue(new Error('upstream'));
      await expect(call().result).rejects.toMatchObject({ statusCode: 502 });
      expect(await costs()).toHaveLength(0);
    });
  });

  it('calculates $13 per 1M characters with the safety margin', () => {
    expect(calculateSpeechCost('a'.repeat(200))).toBeCloseTo(0.0039, 8);
  });

  describe('chat stream', () => {
    const step = (...deltas: object[]) =>
      (async function* () {
        for (const delta of deltas) yield { data: { choices: [{ delta }] } };
      })();

    async function ask(voice?: SpeechLanguage): Promise<StreamChunk[]> {
      const chunks: StreamChunk[] = [];
      const bot = new WizBeeAI(companyId, beeId, 1);
      for await (const chunk of bot.chatStream('Hi', [], undefined, voice)) {
        chunks.push(chunk);
      }
      return chunks;
    }
    const text = (chunks: StreamChunk[]) =>
      chunks.map((c) => (c.type === 'text' ? c.content : '')).join('');

    it('sends the spoken summary as its own chunk', async () => {
      mistral.stream.mockResolvedValue(
        step({ content: '<spo' }, { content: 'ken>Kurz.</spoken>\nLang.' }),
      );
      const chunks = await ask('fr');
      expect(text(chunks)).toBe('Lang.');
      const system = mistral.stream.mock.calls[0][0].messages[0].content;
      expect(system).toContain('Write the spoken text in French');
      expect(chunks.filter((c) => c.type === 'speech')).toEqual([
        { type: 'speech', content: 'Kurz.' },
      ]);
    });

    it('does not read text before a tool call aloud', async () => {
      mistral.stream
        .mockResolvedValueOnce(
          step(
            { content: '<spoken>Gespeichert.</spoken>Moment.' },
            {
              toolCalls: [
                {
                  id: 'a',
                  index: 0,
                  function: { name: 'listApiariesHives', arguments: '{}' },
                },
              ],
            },
          ),
        )
        .mockResolvedValueOnce(
          step({ content: '<spoken>Fertig.</spoken>Fertig, ein Volk.' }),
        );
      const speech = (await ask('de')).filter((c) => c.type === 'speech');
      expect(speech).toEqual([{ type: 'speech', content: 'Fertig.' }]);
    });

    it('passes the language of the request to the model', async () => {
      mistral.stream.mockResolvedValue(
        step({ content: '<spoken>Breve.</spoken>Lungo.' }),
      );
      const written: string[] = [];
      const raw = {
        getHeader: () => 'set',
        setHeader: vi.fn(),
        write: (line: string) => written.push(line),
        end: vi.fn(),
      };
      const req = {
        session: { user: { user_id: companyId, bee_id: beeId, rank: 1 } },
        body: { question: 'Ciao', voice: 'it' },
        headers: {},
        log: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
      };
      await WizBeeController.askWizBeeStream(req as never, { raw } as never);

      expect(written.map((line) => JSON.parse(line))).toContainEqual({
        type: 'speech',
        content: 'Breve.',
      });
      const [system] = mistral.stream.mock.calls[0][0].messages;
      expect(system.content).toContain('Write the spoken text in Italian');
    });

    it('changes nothing without voice', async () => {
      mistral.stream.mockResolvedValue(step({ content: 'Lang. Mehr.' }));
      const chunks = await ask();
      expect(chunks.map((c) => c.type)).toEqual(['text', 'done']);
      const system = mistral.stream.mock.calls[0][0].messages[0].content;
      expect(system).not.toContain('spoken');
    });
  });
});
