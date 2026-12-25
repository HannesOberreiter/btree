/**
 * Account security: password length for new passwords, the password check
 * for an e-mail or password change, and the end of the other sessions after
 * a password change or reset.
 */
import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hashPassword } from '../../src/api/utils/password.util.js';
import { knexConfig } from '../../src/config/environment.config.js';
import type { TestAgent } from '../utils.js';
import { createAgent, doQueryRequest, doRequest } from '../utils.js';

const PASSWORD = 'first_password';

function newUser(prefix: string) {
  return {
    email: `${prefix}${Date.now()}@btree.at`,
    password: PASSWORD,
    name: 'Security Beekeeper',
    lang: 'en',
    newsletter: false,
    source: '0',
  };
}

describe('account security', () => {
  let db: Knex;

  async function register(user: ReturnType<typeof newUser>) {
    const res = await doRequest(
      createAgent(),
      'post',
      '/api/v1/auth/register',
      null,
      null,
      user,
    );
    expect(res.statusCode).toEqual(200);
    await db('bees').where('email', user.email).update({ state: 1 });
  }

  async function login(email: string, password: string) {
    const agent = createAgent();
    const res = await doRequest(
      agent,
      'post',
      '/api/v1/auth/login',
      null,
      null,
      { email, password },
    );
    expect(res.statusCode).toEqual(200);
    return agent;
  }

  async function ping(agent: TestAgent) {
    const res = await doQueryRequest(
      agent,
      '/api/v1/user/session',
      null,
      null,
      null,
    );
    return res.statusCode;
  }

  beforeAll(() => {
    db = knex(knexConfig);
  });

  afterAll(async () => {
    await db.destroy();
  });

  describe('password length', () => {
    it('400 - register with a 7-character password', async () => {
      const res = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/register',
        null,
        null,
        { ...newUser('short'), password: 'seven_7' },
      );
      expect(res.statusCode).toEqual(400);
    });

    it('400 - register with spaces around a short password', async () => {
      const res = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/register',
        null,
        null,
        { ...newUser('spaces'), password: '   short   ' },
      );
      expect(res.statusCode).toEqual(400);
    });

    it('200 - login with an old 6-character password', async () => {
      const user = newUser('oldshort');
      await register(user);
      // Old accounts can have 6-character passwords. Set one directly.
      await db('bees')
        .where('email', user.email)
        .update(await hashPassword('abcdef'));
      const agent = await login(user.email, 'abcdef');
      expect(await ping(agent)).toEqual(200);
    });

    it('400 - reset with a 7-character password', async () => {
      const user = newUser('resetshort');
      await register(user);
      const reset = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/reset',
        null,
        null,
        { email: user.email },
      );
      expect(reset.statusCode).toEqual(200);
      const res = await doRequest(
        createAgent(),
        'patch',
        '/api/v1/auth/reset',
        null,
        null,
        { key: reset.body.token, password: 'seven_7' },
      );
      expect(res.statusCode).toEqual(400);
    });

    it('400 - new password with 7 characters', async () => {
      const user = newUser('newshort');
      await register(user);
      const agent = await login(user.email, PASSWORD);
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        password: PASSWORD,
        newPassword: 'seven_7',
      });
      expect(res.statusCode).toEqual(400);
    });
  });

  it('200 - new password is trimmed, the same as the login', async () => {
    const user = newUser('trim');
    await register(user);
    const agent = await login(user.email, PASSWORD);
    const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
      password: PASSWORD,
      newPassword: '  second_password  ',
    });
    expect(res.statusCode).toEqual(200);
    await login(user.email, 'second_password');
  });

  describe('PATCH /api/v1/user', () => {
    const user = newUser('patch');
    let agent: TestAgent;

    beforeAll(async () => {
      await register(user);
      agent = await login(user.email, PASSWORD);
    });

    it('400 - invalid e-mail', async () => {
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        email: 'not-an-email',
        password: PASSWORD,
      });
      expect(res.statusCode).toEqual(400);
    });

    it('403 - e-mail change without password', async () => {
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        email: `changed${Date.now()}@btree.at`,
      });
      expect(res.statusCode).toEqual(403);
      const row = await db('bees').select('id').where('email', user.email);
      expect(row).toHaveLength(1);
    });

    it('403 - e-mail change with a wrong password', async () => {
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        email: `changed${Date.now()}@btree.at`,
        password: 'wrong_password',
      });
      expect(res.statusCode).toEqual(403);
    });

    it('403 - new password without password', async () => {
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        newPassword: 'second_password',
      });
      expect(res.statusCode).toEqual(403);
    });

    it('200 - same e-mail and other fields without password', async () => {
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        email: user.email,
        username: 'Renamed',
      });
      expect(res.statusCode).toEqual(200);
      expect(res.body.username).toEqual('Renamed');
    });

    it('200 - e-mail change with password', async () => {
      const email = `changed${Date.now()}@btree.at`;
      const res = await doRequest(agent, 'patch', '/api/v1/user', null, null, {
        email,
        password: PASSWORD,
      });
      expect(res.statusCode).toEqual(200);
      expect(res.body.email).toEqual(email);
      user.email = email;
    });
  });

  describe('sessions', () => {
    it('password change ends the other sessions, not the current one', async () => {
      const user = newUser('change');
      await register(user);
      const current = await login(user.email, PASSWORD);
      const other = await login(user.email, PASSWORD);
      expect(await ping(other)).toEqual(200);

      const res = await doRequest(
        current,
        'patch',
        '/api/v1/user',
        null,
        null,
        { password: PASSWORD, newPassword: 'second_password' },
      );
      expect(res.statusCode).toEqual(200);
      expect(await ping(current)).toEqual(200);
      expect(await ping(other)).toEqual(401);
    });

    it('password reset ends all sessions', async () => {
      const user = newUser('reset');
      await register(user);
      const session = await login(user.email, PASSWORD);
      expect(await ping(session)).toEqual(200);

      const reset = await doRequest(
        createAgent(),
        'post',
        '/api/v1/auth/reset',
        null,
        null,
        { email: user.email },
      );
      expect(reset.statusCode).toEqual(200);
      const res = await doRequest(
        createAgent(),
        'patch',
        '/api/v1/auth/reset',
        null,
        null,
        { key: reset.body.token, password: 'second_password' },
      );
      expect(res.statusCode).toEqual(200);
      expect(await ping(session)).toEqual(401);
    });

    it('DELETE /api/v1/user/session ends the other sessions', async () => {
      const user = newUser('logoutall');
      await register(user);
      const current = await login(user.email, PASSWORD);
      const other1 = await login(user.email, PASSWORD);
      const other2 = await login(user.email, PASSWORD);

      const res = await doRequest(
        current,
        'delete',
        '/api/v1/user/session',
        null,
        null,
        {},
      );
      expect(res.statusCode).toEqual(200);
      expect(res.body).toEqual(2);
      expect(await ping(current)).toEqual(200);
      expect(await ping(other1)).toEqual(401);
      expect(await ping(other2)).toEqual(401);
    });
  });
});
