/**
 * POST /auth/demo starts a read-only demo session for the viewer of the demo
 * company after an ALTCHA proof of work. A demo session can only read, and it
 * cannot read the session list or log in to the forum.
 */
import { solveChallenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deleteCompany } from '../../src/api/modules/account_deletion.module.js';
import { rebuildDemoCompany } from '../../src/api/modules/demo.module.js';
import { hashPassword } from '../../src/api/utils/password.util.js';
import { DEMO_ACCOUNTS } from '../../src/config/constants.config.js';
import { knexConfig } from '../../src/config/environment.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import type { TestAgent } from '../utils.js';
import { createAgent, demoUser, doQueryRequest, doRequest } from '../utils.js';

const TODAY = '2026-06-15';
const accounts = DEMO_ACCOUNTS.en;
const VIEWER_PASSWORD = 'viewer_password';

/** Gets a challenge from the server and returns the solved ALTCHA payload. */
async function solvedPayload(agent: TestAgent) {
  const res = await doQueryRequest(
    agent,
    '/api/v1/auth/demo/challenge',
    null,
    null,
    null,
  );
  expect(res.statusCode).toEqual(200);
  const solution = await solveChallenge({ challenge: res.body, deriveKey });
  expect(solution).not.toBeNull();
  return btoa(JSON.stringify({ challenge: res.body, solution }));
}

function expectDemoBlock(res: { statusCode: number; body: any }) {
  expect(res.statusCode).toEqual(403);
  expect(res.body.code).toEqual('DEMO_READ_ONLY');
}

describe('demo session', () => {
  let db: Knex;
  let demo: Awaited<ReturnType<typeof rebuildDemoCompany>>;
  let agent: TestAgent;
  let payload: string;
  let loginRes: Awaited<ReturnType<typeof doRequest>>;

  beforeAll(async () => {
    db = knex(knexConfig);
    demo = await rebuildDemoCompany(KyselyServer.getInstance().db, 'en', TODAY);
    await db('bees')
      .where('id', demo.viewerId)
      .update(await hashPassword(VIEWER_PASSWORD));

    agent = createAgent();
    payload = await solvedPayload(agent);
    loginRes = await doRequest(agent, 'post', '/api/v1/auth/demo', null, null, {
      lang: 'en',
      altcha: payload,
    });
  }, 60_000);

  afterAll(async () => {
    await deleteCompany(KyselyServer.getInstance().db, demo.companyId);
    await db('field_settings')
      .whereIn('bee_id', [demo.ownerId, demo.viewerId])
      .delete();
    await db('bees').whereIn('id', [demo.ownerId, demo.viewerId]).delete();
    await db.destroy();
  });

  describe('POST /api/v1/auth/demo', () => {
    it('starts a demo session for the viewer', () => {
      expect(loginRes.statusCode).toEqual(200);
      expect(loginRes.body.data.email).toEqual(accounts.viewer);
      expect(loginRes.body.data.demo).toEqual(true);
    });

    it('sets a session cookie for 1 day', () => {
      const cookie: string[] = loginRes.headers['set-cookie'] as any;
      const expires = /Expires=([^;]+)/.exec(cookie.join(';'))?.[1];
      const hours = (Date.parse(expires ?? '') - Date.now()) / 3_600_000;
      expect(hours).toBeGreaterThan(23);
      expect(hours).toBeLessThanOrEqual(24);
    });

    it('403 - same captcha solution two times', async () => {
      const res = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/demo',
        null,
        null,
        { lang: 'en', altcha: payload },
      );
      expect(res.statusCode).toEqual(403);
    });

    it('403 - invalid captcha', async () => {
      const res = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/demo',
        null,
        null,
        { lang: 'en', altcha: 'invalid' },
      );
      expect(res.statusCode).toEqual(403);
    });

    it('400 - unknown language', async () => {
      const res = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/demo',
        null,
        null,
        { lang: 'fr', altcha: 'invalid' },
      );
      expect(res.statusCode).toEqual(400);
    });
  });

  describe('read-only hook', () => {
    it('GET /api/v1/user returns demo true', async () => {
      const res = await doQueryRequest(agent, '/api/v1/user', null, null, null);
      expect(res.statusCode).toEqual(200);
      expect(res.body.demo).toEqual(true);
    });

    it.each([
      ['patch', '/api/v1/user'],
      ['patch', '/api/v1/user/delete'],
      ['patch', '/api/v1/user/company'],
      ['post', '/api/v1/user/federatedCredentials'],
      ['post', '/api/v1/user/passkeys/options'],
      ['post', '/api/v1/user/passkeys'],
      ['delete', '/api/v1/user/passkeys/1'],
      ['delete', '/api/v1/user/session/1'],
      ['delete', '/api/v1/user/session'],
      ['delete', '/api/v1/company_user/1'],
      ['post', '/api/v1/company'],
      ['patch', '/api/v1/field_setting'],
      ['post', '/api/v1/apiary'],
      ['post', '/api/v1/auth/login'],
      ['post', '/api/v1/not-a-route'],
    ])('403 - %s %s', async (method, route) => {
      expectDemoBlock(await doRequest(agent, method, route, null, null, {}));
    });

    it.each([
      '/api/v1/user/session',
      '/api/v1/user/passkeys',
      '/api/v1/auth/discourse',
    ])('403 - GET %s', async (route) => {
      expectDemoBlock(await doQueryRequest(agent, route, null, null, null));
    });

    it('200 - reads data', async () => {
      const res = await doQueryRequest(
        agent,
        '/api/v1/apiary',
        null,
        null,
        null,
      );
      expect(res.statusCode).toEqual(200);
    });

    it('200 - POST /api/v1/charge/batchGet', async () => {
      const row = await db('charges')
        .where('user_id', demo.companyId)
        .first('id');
      const res = await doRequest(
        agent,
        'post',
        '/api/v1/charge/batchGet',
        null,
        null,
        { ids: [row.id] },
      );
      expect(res.statusCode).toEqual(200);
      expect(res.body).toHaveLength(1);
    });

    it('200 - POST /api/v1/option/:table/batchGet', async () => {
      const row = await db('hive_types')
        .where('user_id', demo.companyId)
        .first('id');
      const res = await doRequest(
        agent,
        'post',
        '/api/v1/option/hive_types/batchGet',
        null,
        null,
        { ids: [row.id] },
      );
      expect(res.statusCode).toEqual(200);
      expect(res.body).toHaveLength(1);
    });

    it('200 - ping and logout', async () => {
      const ping = await doQueryRequest(
        agent,
        '/api/v1/auth/ping',
        null,
        null,
        null,
      );
      expect(ping.statusCode).toEqual(200);
      const logout = await doQueryRequest(
        agent,
        '/api/v1/auth/logout',
        null,
        null,
        null,
      );
      expect(logout.statusCode).toEqual(200);
      const after = await doQueryRequest(
        agent,
        '/api/v1/auth/ping',
        null,
        null,
        null,
      );
      expect(after.statusCode).toEqual(401);
    });
  });

  describe('password login', () => {
    it('a login of the viewer is a demo session', async () => {
      const viewer = createAgent();
      const login = await doRequest(
        viewer,
        'post',
        '/api/v1/auth/login',
        null,
        null,
        { email: accounts.viewer, password: VIEWER_PASSWORD },
      );
      expect(login.statusCode).toEqual(200);
      expect(login.body.data.demo).toEqual(true);
      expectDemoBlock(
        await doRequest(viewer, 'patch', '/api/v1/user', null, null, {}),
      );
    });

    it('a login of another account is not a demo session', async () => {
      const user = createAgent();
      const login = await doRequest(
        user,
        'post',
        '/api/v1/auth/login',
        null,
        null,
        { email: demoUser.email, password: demoUser.password },
      );
      expect(login.statusCode).toEqual(200);
      expect(login.body.data.demo).toEqual(false);
      const res = await doQueryRequest(user, '/api/v1/user', null, null, null);
      expect(res.body.demo).toEqual(false);
    });
  });
});
