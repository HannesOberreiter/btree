import { createHash } from 'node:crypto';

import { hash } from '@node-rs/argon2';
import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { up as wrapLegacyHashes } from '../../db/migrations/20261203150000_wrap_bees_password_hashes.js';
import {
  hashPassword,
  verifyPassword,
} from '../../src/api/utils/password.util.js';
import { knexConfig } from '../../src/config/environment.config.js';
import { createAgent, demoUser, doRequest } from '../utils.js';

const ARGON2ID = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};
const salt = 'a'.repeat(96);

function legacyHash(password: string, legacySalt: string) {
  const inner = createHash('sha512').update(password).digest('hex');
  return createHash('sha512')
    .update(inner + legacySalt)
    .digest('hex');
}

describe('verifyPassword', () => {
  it('accepts plain argon2id without rehash', async () => {
    const { password, salt: newSalt } = await hashPassword('secret_pw');
    expect(password.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')).toBe(true);
    expect(newSalt).toBeNull();
    expect(await verifyPassword('secret_pw', password, null)).toEqual({
      valid: true,
      needsRehash: false,
    });
    expect(await verifyPassword('wrong_pw', password, null)).toEqual({
      valid: false,
      needsRehash: false,
    });
  });

  it('accepts a legacy hash and asks for a rehash', async () => {
    const stored = legacyHash('secret_pw', salt);
    expect(await verifyPassword('secret_pw', stored, salt)).toEqual({
      valid: true,
      needsRehash: true,
    });
    expect(await verifyPassword('wrong_pw', stored, salt)).toEqual({
      valid: false,
      needsRehash: false,
    });
    expect(await verifyPassword('secret_pw', stored, null)).toEqual({
      valid: false,
      needsRehash: false,
    });
  });

  it('accepts a wrapped legacy hash and asks for a rehash', async () => {
    const stored = await hash(legacyHash('secret_pw', salt), ARGON2ID);
    expect(await verifyPassword('secret_pw', stored, salt)).toEqual({
      valid: true,
      needsRehash: true,
    });
    expect(await verifyPassword('wrong_pw', stored, salt)).toEqual({
      valid: false,
      needsRehash: false,
    });
  });

  it('rejects empty, malformed and placeholder values', async () => {
    for (const stored of [null, '', '$argon2id$broken', 'ab'.repeat(40)]) {
      expect(await verifyPassword('secret_pw', stored, salt)).toEqual({
        valid: false,
        needsRehash: false,
      });
    }
  });
});

describe('password hash upgrade', () => {
  const user = {
    email: `hashupgrade${Date.now()}@btree.at`,
    password: demoUser.password,
    name: 'Hash Upgrade',
    lang: 'en',
    newsletter: false,
    source: '0',
  };
  let db: Knex;

  async function storedHash() {
    return db('bees')
      .select('password', 'salt')
      .where('email', user.email)
      .first();
  }

  async function login(password: string) {
    return doRequest(createAgent(), 'post', '/api/v1/auth/login', null, null, {
      email: user.email,
      password,
    });
  }

  beforeAll(async () => {
    db = knex(knexConfig);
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
  });

  afterAll(async () => {
    await db.destroy();
  });

  it('registers with plain argon2id', async () => {
    const row = await storedHash();
    expect(row.password.startsWith('$argon2id$')).toBe(true);
    expect(row.salt).toBeNull();
    expect((await login(user.password)).statusCode).toEqual(200);
  });

  it('migration wraps a legacy hash, login upgrades it', async () => {
    const legacy = legacyHash(user.password, salt);
    await db('bees')
      .where('email', user.email)
      .update({ password: legacy, salt });

    await wrapLegacyHashes(db);
    const wrapped = await storedHash();
    expect(wrapped.password.startsWith('$argon2id$')).toBe(true);
    expect(wrapped.password).not.toEqual(legacy);
    expect(wrapped.salt).toEqual(salt);

    expect((await login('wrong_pw_123')).statusCode).toEqual(403);
    expect(await storedHash()).toEqual(wrapped);

    expect((await login(user.password)).statusCode).toEqual(200);
    const upgraded = await storedHash();
    expect(upgraded.password.startsWith('$argon2id$')).toBe(true);
    expect(upgraded.password).not.toEqual(wrapped.password);
    expect(upgraded.salt).toBeNull();

    expect((await login(user.password)).statusCode).toEqual(200);
  });

  it('login upgrades an unwrapped legacy hash', async () => {
    await db('bees')
      .where('email', user.email)
      .update({ password: legacyHash(user.password, salt), salt });

    expect((await login(user.password)).statusCode).toEqual(200);
    const upgraded = await storedHash();
    expect(upgraded.password.startsWith('$argon2id$')).toBe(true);
    expect(upgraded.salt).toBeNull();
  });
});
