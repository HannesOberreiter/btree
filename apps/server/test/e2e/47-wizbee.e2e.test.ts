import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  calculateTokenCost,
  calculateTranscriptionCost,
  checkMonthlyBudget,
  getMonthlyUsage,
} from '../../src/api/controllers/wizbee.controller.js';
import { mistralAI } from '../../src/config/environment.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import { deltaText } from '../../src/services/wizbee.service.js';

describe('WizBee stream text', () => {
  it('returns string content as it is', () => {
    expect(deltaText('Hallo')).toBe('Hallo');
  });

  it('keeps the text and skips the thinking of a mixed event', () => {
    // A reasoning model ends its thinking and starts the answer in one event.
    expect(
      deltaText([
        {
          type: 'thinking',
          thinking: [{ type: 'text', text: 'The user wants a greeting.' }],
        },
        { type: 'text', text: 'Hallo' },
      ]),
    ).toBe('Hallo');
  });

  it('returns an empty text for thinking only or no content', () => {
    expect(
      deltaText([
        { type: 'thinking', thinking: [{ type: 'text', text: 'Plan' }] },
      ]),
    ).toBe('');
    expect(deltaText(undefined)).toBe('');
    expect(deltaText(null)).toBe('');
  });
});

describe('WizBee token cost', () => {
  it('returns zero without tokens', () => {
    expect(calculateTokenCost(0, 0)).toBe(0);
  });

  it('applies the safety margin to input and output tokens', () => {
    // 1K input + 1K output at $0.0007/$0.0021 per 1K with the 1.5 margin.
    expect(calculateTokenCost(1000, 1000)).toBeCloseTo(
      (0.0007 + 0.0021) * 1.5,
      6,
    );
  });

  it('counts input and output tokens at their own prices', () => {
    expect(calculateTokenCost(1000, 0)).toBeCloseTo(0.0007 * 1.5, 6);
    expect(calculateTokenCost(0, 1000)).toBeCloseTo(0.0021 * 1.5, 6);
  });
});

describe('WizBee transcription cost', () => {
  it('charges voice notes per audio minute', () => {
    // 60 s at $0.0035 per minute with the 1.5 safety margin.
    expect(
      calculateTranscriptionCost({
        promptTokens: 5,
        completionTokens: 51,
        audioSeconds: 60,
      }),
    ).toBeCloseTo(0.00525, 6);
  });

  it('falls back to the token cost without an audio length', () => {
    expect(
      calculateTranscriptionCost({
        promptTokens: 1000,
        completionTokens: 1000,
        audioSeconds: null,
      }),
    ).toBeCloseTo((0.0007 + 0.0021) * 1.5, 6);
  });
});

describe('WizBee monthly budget', () => {
  const db = KyselyServer.getInstance().db;
  const limit = mistralAI.monthlyBudgetEUR;
  let companyId = 0;

  beforeAll(async () => {
    const company = await db
      .insertInto('companies')
      .values({ name: `WizBee budget ${Date.now()}` })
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

  beforeEach(async () => {
    await db
      .deleteFrom('wizbee_requests')
      .where('user_id', '=', companyId)
      .execute();
  });

  async function insertRequest(costEur: number, requestTime: Date) {
    await db
      .insertInto('wizbee_requests')
      .values({
        user_id: companyId,
        tokens_input: 1000,
        tokens_output: 500,
        cost_eur: costEur,
        user_request: 'budget test',
        request_time: requestTime,
      })
      .execute();
  }

  it('treats a company without requests as within budget', async () => {
    const usage = await getMonthlyUsage(companyId);

    expect(usage.totalRequests).toBe(0);
    expect(usage.estimatedCostEUR).toBe(0);
    expect(usage.monthlyLimitEUR).toBe(limit);
    expect(usage.remainingBudgetEUR).toBe(limit);
    expect(usage.isOverBudget).toBe(false);
    expect(await checkMonthlyBudget(companyId)).toBe(true);
  });

  it('aggregates only the current calendar month', async () => {
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15);
    await insertRequest(limit * 0.2, now);
    await insertRequest(limit * 0.1, now);
    await insertRequest(limit * 10, lastMonth);

    const usage = await getMonthlyUsage(companyId);

    expect(usage.totalRequests).toBe(2);
    expect(usage.totalInputTokens).toBe(2000);
    expect(usage.totalOutputTokens).toBe(1000);
    expect(usage.estimatedCostEUR).toBeCloseTo(limit * 0.3, 6);
    expect(usage.remainingBudgetEUR).toBeCloseTo(limit * 0.7, 6);
    expect(usage.isOverBudget).toBe(false);
  });

  it('stays within budget below the limit', async () => {
    await insertRequest(limit / 2, new Date());

    const usage = await getMonthlyUsage(companyId);

    expect(usage.isOverBudget).toBe(false);
    expect(usage.remainingBudgetEUR).toBeCloseTo(limit / 2, 6);
    expect(await checkMonthlyBudget(companyId)).toBe(true);
  });

  it('blocks at exactly the limit', async () => {
    await insertRequest(limit, new Date());

    const usage = await getMonthlyUsage(companyId);

    expect(usage.isOverBudget).toBe(true);
    expect(usage.remainingBudgetEUR).toBe(0);
    expect(await checkMonthlyBudget(companyId)).toBe(false);
  });

  it('blocks above the limit and clamps the remaining budget to zero', async () => {
    await insertRequest(limit * 2, new Date());

    const usage = await getMonthlyUsage(companyId);

    expect(usage.isOverBudget).toBe(true);
    expect(usage.remainingBudgetEUR).toBe(0);
    expect(await checkMonthlyBudget(companyId)).toBe(false);
  });
});
