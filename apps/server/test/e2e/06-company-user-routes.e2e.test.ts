import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { leaveCompany } from '../../src/api/modules/company_user.module.js';
import { DEMO_EMAILS, ROLES } from '../../src/config/constants.config.js';
import { knexConfig } from '../../src/config/environment.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import type { TestAgent } from '../utils.js';
import {
  createAgent,
  createAuthenticatedAgent,
  demoUser,
  doQueryRequest,
  doRequest,
  expectations,
} from '../utils.js';

const newUser = 'newUser@demo.at';

describe('company User routes', () => {
  const route = '/api/v1/company_user';
  let agent: TestAgent;
  let accessToken: any;
  let db: Knex;

  beforeAll(async () => {
    db = knex(knexConfig);
    agent = await createAuthenticatedAgent();
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe('/api/v1/company_user/user', () => {
    it('401 - no header', async () => {
      const res = await doQueryRequest(
        createAgent(),
        `${route}/user`,
        null,
        null,
        null,
      );
      expect(res.statusCode).toEqual(401);
      expect(res.errors, 'JsonWebTokenError');
    });

    it('add_user 401 - no header', async () => {
      const res = await doRequest(
        createAgent(),
        'post',
        `${route}/add_user`,
        null,
        null,
        { email: newUser },
      );
      expect(res.statusCode).toEqual(401);
      expect(res.errors, 'JsonWebTokenError');
    });

    it('200 - get', async () => {
      const res = await doQueryRequest(
        agent,
        `${route}/user`,
        null,
        accessToken,
        null,
      );
      expect(res.statusCode).toEqual(200);
      expect(res.body).toBeInstanceOf(Array);
    });

    it('add_user 200 - success', async () => {
      const res = await doRequest(
        agent,
        'post',
        `${route}/add_user`,
        null,
        accessToken,
        { email: newUser },
      );
      expect(res.statusCode).toEqual(200);
      expect(res.body.email, newUser);
      expect(res.body).toHaveProperty('id');
      const newId = res.body.id;
      const res2 = await doRequest(
        agent,
        'delete',
        `${route}/remove_user`,
        newId,
        accessToken,
        {},
      );
      expect(res2.statusCode).toEqual(200);
      expect(res2.body).toBe(1);
    });

    it('add_user 403 - demo account', async () => {
      for (const email of DEMO_EMAILS) {
        const res = await doRequest(
          agent,
          'post',
          `${route}/add_user`,
          null,
          accessToken,
          { email: email.toUpperCase() },
        );
        expect(res.statusCode).toEqual(403);
      }
      const added = await db('bees')
        .join('company_bee', 'company_bee.bee_id', 'bees.id')
        .whereIn('bees.email', DEMO_EMAILS)
        .first('bees.id');
      expect(added).toBeUndefined();
    });
  });

  describe('/api/v1/company_user/', () => {
    it('delete 401 - no header', async () => {
      const res = await doRequest(
        createAgent(),
        'delete',
        `${route}/1`,
        null,
        null,
        {},
      );
      expect(res.statusCode).toEqual(401);
      expect(res.errors, 'JsonWebTokenError');
    });

    it('patch 401 - no header', async () => {
      const res = await doRequest(
        createAgent(),
        'patch',
        `${route}/1`,
        null,
        null,
        { rank: 1 },
      );
      expect(res.statusCode).toEqual(401);
      expect(res.errors, 'JsonWebTokenError');
    });

    it('patch 400 - missing rank', async () => {
      const res = await doRequest(agent, 'patch', `${route}/1`, null, null, {});
      expect(res.statusCode).toEqual(400);
      expectations(res, 'rank', 'requiredField');
    });

    it('patch 200 - success', async () => {
      const res = await doRequest(agent, 'patch', route, 1, accessToken, {
        rank: 1,
      });
      expect(res.statusCode).toEqual(200);
      expect(res.body).toBe(1);
    });
  });

  describe('patch /:id rank validation', () => {
    let testCompanyId: number;
    let targetBeeId: number;
    let adminBeeId: number;
    let savedCompany: number | null;

    beforeAll(async () => {
      const bee = await db('bees').where('email', demoUser.email).first('id');
      adminBeeId = bee.id;
      ({ saved_company: savedCompany } = await db('bees')
        .where('id', adminBeeId)
        .first('saved_company'));

      const now = Date.now();
      [targetBeeId] = await db('bees').insert({
        email: `rank-target${now}@demo.at`,
      });
      [testCompanyId] = await db('companies').insert({
        name: `RankTest${now}`,
      });
      await db('company_bee').insert([
        { bee_id: adminBeeId, user_id: testCompanyId, rank: ROLES.admin },
        { bee_id: targetBeeId, user_id: testCompanyId, rank: ROLES.read },
      ]);

      // Switch the agent's active company to the test company
      const change = await doRequest(
        agent,
        'patch',
        '/api/v1/user/company',
        null,
        null,
        { saved_company: testCompanyId },
      );
      expect(change.statusCode).toEqual(200);
    });

    afterAll(async () => {
      await db('bees')
        .where('id', adminBeeId)
        .update({ saved_company: savedCompany });
      await db('company_bee').where('user_id', testCompanyId).del();
      await db('companies').where('id', testCompanyId).del();
      await db('bees').where('id', targetBeeId).del();
    });

    it('200 - all valid role values accepted (admin, user, read, ghost)', async () => {
      for (const rank of Object.values(ROLES)) {
        const res = await doRequest(agent, 'patch', route, targetBeeId, null, {
          rank,
        });
        expect(res.statusCode).toEqual(200);
        expect(res.body).toBe(1);
        const row = await db('company_bee')
          .where('bee_id', targetBeeId)
          .where('user_id', testCompanyId)
          .first('rank');
        expect(row.rank).toBe(rank);
      }
    });

    it('400 - invalid rank values rejected without DB change', async () => {
      // Reset to a known rank
      await db('company_bee')
        .where('bee_id', targetBeeId)
        .where('user_id', testCompanyId)
        .update({ rank: ROLES.read });

      const invalidValues: unknown[] = [
        0,
        99,
        -1,
        1.5,
        'admin',
        null,
        true,
        5,
        100,
      ];
      for (const rank of invalidValues) {
        const res = await doRequest(agent, 'patch', route, targetBeeId, null, {
          rank,
        });
        expect(res.statusCode).toEqual(400);
        const row = await db('company_bee')
          .where('bee_id', targetBeeId)
          .where('user_id', testCompanyId)
          .first('rank');
        expect(row.rank).toBe(ROLES.read);
      }
    });

    it('403 - read-only member cannot change ranks', async () => {
      // Create a separate agent and switch to a company where they are read-only
      const readOnlyAgent = await createAuthenticatedAgent();
      const now = Date.now();
      const [roCompanyId] = await db('companies').insert({
        name: `ReadOnlyRank${now}`,
      });
      const [roTargetBeeId] = await db('bees').insert({
        email: `ro-target${now}@demo.at`,
      });
      // The demo user is read-only in this company, another bee is admin
      await db('company_bee').insert([
        { bee_id: adminBeeId, user_id: roCompanyId, rank: ROLES.read },
        { bee_id: roTargetBeeId, user_id: roCompanyId, rank: ROLES.admin },
      ]);

      try {
        const change = await doRequest(
          readOnlyAgent,
          'patch',
          '/api/v1/user/company',
          null,
          null,
          { saved_company: roCompanyId },
        );
        expect(change.statusCode).toEqual(200);

        const res = await doRequest(
          readOnlyAgent,
          'patch',
          route,
          roTargetBeeId,
          null,
          { rank: ROLES.user },
        );
        expect(res.statusCode).toEqual(403);

        // Verify DB unchanged
        const row = await db('company_bee')
          .where('bee_id', roTargetBeeId)
          .where('user_id', roCompanyId)
          .first('rank');
        expect(row.rank).toBe(ROLES.admin);
      } finally {
        await db('company_bee').where('user_id', roCompanyId).del();
        await db('companies').where('id', roCompanyId).del();
        await db('bees').where('id', roTargetBeeId).del();
      }
    });

    it('200 with 0 affected - cross-workspace isolation (admin of company A cannot change rank in company B)', async () => {
      // Create a separate company B with a different user
      const now = Date.now();
      const [companyBId] = await db('companies').insert({
        name: `OtherCompany${now}`,
      });
      const [companyBBeeId] = await db('bees').insert({
        email: `company-b${now}@demo.at`,
      });
      await db('company_bee').insert({
        bee_id: companyBBeeId,
        user_id: companyBId,
        rank: ROLES.admin,
      });

      try {
        // The agent is admin of testCompanyId, not companyBId.
        // Trying to patch a bee that only exists in company B should affect 0 rows.
        const res = await doRequest(
          agent,
          'patch',
          route,
          companyBBeeId,
          null,
          { rank: ROLES.read },
        );
        expect(res.statusCode).toEqual(200);
        expect(res.body).toBe(0);

        // Verify company B's data is unchanged
        const row = await db('company_bee')
          .where('bee_id', companyBBeeId)
          .where('user_id', companyBId)
          .first('rank');
        expect(row.rank).toBe(ROLES.admin);
      } finally {
        await db('company_bee').where('user_id', companyBId).del();
        await db('companies').where('id', companyBId).del();
        await db('bees').where('id', companyBBeeId).del();
      }
    });
  });

  describe('delete /:company_id error codes', () => {
    it('403 COMPANY_HAS_NO_OTHER_USERS - only user of the company', async () => {
      const temp = await doRequest(
        agent,
        'post',
        '/api/v1/company',
        null,
        accessToken,
        { name: `TempLeave${Date.now()}` },
      );
      expect(temp.statusCode).toEqual(200);
      try {
        const res = await doRequest(
          agent,
          'delete',
          route,
          temp.body.id,
          accessToken,
          {},
        );
        expect(res.statusCode).toEqual(403);
        expect(res.body.code).toEqual('COMPANY_HAS_NO_OTHER_USERS');
      } finally {
        const del = await doRequest(
          agent,
          'delete',
          '/api/v1/company',
          temp.body.id,
          accessToken,
          {},
        );
        expect(del.statusCode).toEqual(200);
      }
    });

    it('403 LAST_COMPANY - last company of the user', async () => {
      const now = Date.now();
      const [beeId] = await db('bees').insert({
        email: `leave${now}@demo.at`,
      });
      const [otherBeeId] = await db('bees').insert({
        email: `stay${now}@demo.at`,
      });
      const [companyId] = await db('companies').insert({
        name: `Leave${now}`,
      });
      await db('company_bee').insert([
        { bee_id: beeId, user_id: companyId, rank: 2 },
        { bee_id: otherBeeId, user_id: companyId, rank: 1 },
      ]);
      try {
        await expect(
          leaveCompany(KyselyServer.getInstance().db, beeId, companyId),
        ).rejects.toMatchObject({ statusCode: 403, code: 'LAST_COMPANY' });
      } finally {
        await db('bees').whereIn('id', [beeId, otherBeeId]).del();
        await db('companies').where('id', companyId).del();
      }
    });
  });
});
