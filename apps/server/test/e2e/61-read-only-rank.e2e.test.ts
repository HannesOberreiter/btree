/**
 * A read-only member (rank 3) cannot use WizBee, cannot redeem coupons,
 * cannot read the payment statistics, and sees only the own entry in the
 * member list.
 */
import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { knexConfig } from '../../src/config/environment.config.js';
import type { TestAgent } from '../utils.js';
import {
  createAuthenticatedAgent,
  demoUser,
  doQueryRequest,
  doRequest,
} from '../utils.js';

describe('read-only rank', () => {
  let db: Knex;
  let agent: TestAgent;
  let beeId: number;
  let otherBeeId: number;
  let companyId: number;
  let savedCompany: number | null;

  beforeAll(async () => {
    db = knex(knexConfig);
    const bee = await db('bees').where('email', demoUser.email).first('id');
    beeId = bee.id;
    ({ saved_company: savedCompany } = await db('bees')
      .where('id', beeId)
      .first('saved_company'));
    [companyId] = await db('companies').insert({
      name: `ReadOnly${Date.now()}`,
    });
    [otherBeeId] = await db('bees').insert({
      email: `readonly-other${Date.now()}@demo.at`,
    });
    await db('company_bee').insert([
      { bee_id: beeId, user_id: companyId, rank: 3 },
      { bee_id: otherBeeId, user_id: companyId, rank: 1 },
    ]);

    // A separate session, so the other tests keep the admin session.
    agent = await createAuthenticatedAgent();
    const change = await doRequest(
      agent,
      'patch',
      '/api/v1/user/company',
      null,
      null,
      { saved_company: companyId },
    );
    expect(change.statusCode).toEqual(200);
  });

  afterAll(async () => {
    await db('bees').where('id', beeId).update({ saved_company: savedCompany });
    await db('bees').where('id', otherBeeId).del();
    await db('companies').where('id', companyId).del();
    await db.destroy();
  });

  it('403 - WizBee ask', async () => {
    const res = await doRequest(
      agent,
      'post',
      '/api/v1/wizbee/ask/stream',
      null,
      null,
      { question: 'How many hives do I have?' },
    );
    expect(res.statusCode).toEqual(403);
  });

  it('403 - WizBee usage', async () => {
    const res = await doQueryRequest(
      agent,
      '/api/v1/wizbee/usage',
      null,
      null,
      null,
    );
    expect(res.statusCode).toEqual(403);
  });

  it('403 - coupon', async () => {
    const res = await doRequest(
      agent,
      'post',
      '/api/v1/company/coupon',
      null,
      null,
      { coupon: `READONLY_${Date.now()}` },
    );
    expect(res.statusCode).toEqual(403);
  });

  it('403 - payment statistics', async () => {
    const res = await doQueryRequest(
      agent,
      '/api/v1/company/payments',
      null,
      null,
      null,
    );
    expect(res.statusCode).toEqual(403);
  });

  it('200 - member list has only the own entry', async () => {
    const res = await doQueryRequest(
      agent,
      '/api/v1/company_user/user',
      null,
      null,
      null,
    );
    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].bee_id).toEqual(beeId);
    expect(res.body[0].user.email).toEqual(demoUser.email);
  });
});
