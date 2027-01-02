import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
} from 'node:crypto';

import { isoCBOR } from '@simplewebauthn/server/helpers';
import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { knexConfig } from '../../src/config/environment.config.js';
import { RedisServer } from '../../src/servers/redis.server.js';
import type { TestAgent } from '../utils.js';
import { createAgent, doQueryRequest, doRequest } from '../utils.js';

const redis = new RedisServer();
let db: Knex;
let ipCounter = 0;

beforeAll(async () => {
  db = knex(knexConfig);
  await redis.start();
});

afterAll(async () => {
  await db.destroy();
  await redis.stop();
});

function newAgent() {
  ipCounter += 1;
  return createAgent('10.0.0.' + ipCounter);
}

async function authenticationOptions(agent: TestAgent) {
  const res = await doRequest(
    agent,
    'post',
    '/api/v1/auth/passkey/options',
    null,
    null,
    {},
  );
  expect(res.statusCode).toEqual(200);
  return res.body;
}

async function createFixture(prefix: string) {
  const { user, beeId } = await createUser(prefix);
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const jwk = publicKey.export({ format: 'jwk' });
  const coseKey = new Map<number, number | Buffer>([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, Buffer.from(jwk.x!, 'base64url')],
    [-3, Buffer.from(jwk.y!, 'base64url')],
  ]);
  const credentialId = randomBytes(32).toString('base64url');
  const userHandle = randomBytes(32).toString('base64url');
  await db('bees').where('id', beeId).update({ webauthn_user_id: userHandle });
  const inserted = await db('webauthn_credentials').insert({
    bee_id: beeId,
    credential_id: credentialId,
    public_key: Buffer.from(isoCBOR.encode(coseKey)),
    counter: 0,
    transports: JSON.stringify(['internal']),
    name: 'Test passkey',
  });

  return {
    user,
    beeId,
    credentialRowId: inserted[0],
    credentialId,
    userHandle,
    privateKey,
  };
}

function assertion(
  fixture: Awaited<ReturnType<typeof createFixture>>,
  options: any,
) {
  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: options.options.challenge,
      origin: 'http://localhost:9000',
      crossOrigin: false,
    }),
  );
  const counter = Buffer.alloc(4);
  counter.writeUInt32BE(1);
  const authenticatorData = Buffer.concat([
    createHash('sha256').update('localhost').digest(),
    Buffer.from([0x05]),
    counter,
  ]);
  const clientDataHash = createHash('sha256').update(clientDataJSON).digest();
  const signature = sign(
    'sha256',
    Buffer.concat([authenticatorData, clientDataHash]),
    fixture.privateKey,
  );

  return {
    id: fixture.credentialId,
    rawId: fixture.credentialId,
    response: {
      clientDataJSON: clientDataJSON.toString('base64url'),
      authenticatorData: authenticatorData.toString('base64url'),
      signature: signature.toString('base64url'),
      userHandle: fixture.userHandle,
    },
    clientExtensionResults: {},
    type: 'public-key',
  };
}

async function createUser(prefix: string) {
  const user = {
    email: prefix + Date.now() + randomBytes(4).toString('hex') + '@btree.at',
    password: 'test_btree',
    name: 'Passkey Beekeeper',
    lang: 'en',
    newsletter: false,
    source: '0',
  };
  const registered = await doRequest(
    newAgent(),
    'post',
    '/api/v1/auth/register',
    null,
    null,
    user,
  );
  expect(registered.statusCode).toEqual(200);
  await db('bees').where('email', user.email).update({ state: 1 });
  const bee = await db('bees').where('email', user.email).first('id');
  return { user, beeId: bee.id as number };
}

async function login(user: { email: string; password: string }) {
  const agent = newAgent();
  const res = await doRequest(
    agent,
    'post',
    '/api/v1/auth/login',
    null,
    null,
    user,
  );
  expect(res.statusCode).toEqual(200);
  return agent;
}

function signUpInput(prefix: string) {
  return {
    email: prefix + Date.now() + randomBytes(4).toString('hex') + '@btree.at',
    name: prefix + ' company',
    lang: 'en',
    newsletter: false,
    source: '0',
  };
}

async function signUpOptions(
  agent: TestAgent,
  input: ReturnType<typeof signUpInput>,
) {
  return doRequest(
    agent,
    'post',
    '/api/v1/auth/passkey/register/options',
    null,
    null,
    input,
  );
}

async function signUpRegister(
  agent: TestAgent,
  challengeId: string,
  response: any,
  name?: string,
) {
  return doRequest(agent, 'post', '/api/v1/auth/passkey/register', null, null, {
    challengeId,
    response,
    name,
  });
}

async function registerPasskeyAccount(prefix: string) {
  const input = signUpInput(prefix);
  const agent = newAgent();
  const options = await signUpOptions(agent, input);
  expect(options.statusCode).toEqual(200);
  const credential = registration(options.body.options);
  const res = await signUpRegister(
    agent,
    options.body.challengeId,
    credential.response,
    'My new passkey',
  );
  expect(res.statusCode).toEqual(200);
  const bee = await db('bees').where('email', input.email).first();
  const storedCredential = await db('webauthn_credentials')
    .where('bee_id', bee.id)
    .first();
  return { input, agent, options, credential, res, bee, storedCredential };
}

async function sessionRecord(beeId: number) {
  const keys: string[] = [];
  for await (const batch of RedisServer.client.scanIterator({
    MATCH: 'btree_sess:' + beeId + ':*',
  })) {
    keys.push(...batch);
  }
  expect(keys).toHaveLength(1);
  const value = await RedisServer.client.get(keys[0]);
  return { key: keys[0], value: JSON.parse(value!) };
}

async function ageLogin(beeId: number) {
  const session = await sessionRecord(beeId);
  session.value.login_at = new Date(Date.now() - 16 * 60 * 1000).toISOString();
  const ttl = await RedisServer.client.ttl(session.key);
  await RedisServer.client.setEx(
    session.key,
    ttl,
    JSON.stringify(session.value),
  );
}

function registration(
  options: any,
  overrides?: { challenge?: string; origin?: string; rpId?: string },
) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const jwk = publicKey.export({ format: 'jwk' });
  const coseKey = new Map<number, number | Buffer>([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, Buffer.from(jwk.x!, 'base64url')],
    [-3, Buffer.from(jwk.y!, 'base64url')],
  ]);
  const credentialId = randomBytes(32);
  const credentialLength = Buffer.alloc(2);
  credentialLength.writeUInt16BE(credentialId.length);
  const authenticatorData = Buffer.concat([
    createHash('sha256')
      .update(overrides?.rpId ?? 'localhost')
      .digest(),
    Buffer.from([0x45]),
    Buffer.alloc(4),
    Buffer.alloc(16),
    credentialLength,
    credentialId,
    Buffer.from(isoCBOR.encode(coseKey)),
  ]);
  const attestationObject = Buffer.from(
    isoCBOR.encode(
      new Map([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authenticatorData],
      ]),
    ),
  );
  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: 'webauthn.create',
      challenge: overrides?.challenge ?? options.challenge,
      origin: overrides?.origin ?? 'http://localhost:9000',
      crossOrigin: false,
    }),
  );
  const id = credentialId.toString('base64url');
  return {
    privateKey,
    credentialId: id,
    response: {
      id,
      rawId: id,
      response: {
        clientDataJSON: clientDataJSON.toString('base64url'),
        attestationObject: attestationObject.toString('base64url'),
        transports: ['internal'],
      },
      clientExtensionResults: {},
      type: 'public-key',
    },
  };
}

describe('passkey authentication', () => {
  it('200 - returns discoverable options with a challenge id', async () => {
    const body = await authenticationOptions(newAgent());

    expect(body.challengeId).toEqual(expect.any(String));
    expect(body.options.challenge).toEqual(expect.any(String));
    expect(body.options.rpId).toEqual('localhost');
    expect(body.options.allowCredentials).toEqual([]);
    expect(body.options.userVerification).toEqual('preferred');
  });

  it('403 - unknown credential is generic and the challenge is single use', async () => {
    const agent = newAgent();
    const body = await authenticationOptions(agent);
    const key = 'btree_passkey_auth:' + body.challengeId;
    expect(await RedisServer.client.ttl(key)).toBeGreaterThan(0);
    expect(await RedisServer.client.ttl(key)).toBeLessThanOrEqual(300);

    const payload = {
      challengeId: body.challengeId,
      response: {
        id: 'dW5rbm93bi1jcmVkZW50aWFs',
        rawId: 'dW5rbm93bi1jcmVkZW50aWFs',
        response: {
          clientDataJSON: 'e30',
          authenticatorData: 'e30',
          signature: 'e30',
          userHandle: 'dXNlci1oYW5kbGU',
        },
        clientExtensionResults: {},
        type: 'public-key',
      },
    };
    const res = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      payload,
    );

    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('invalid passkey');
    expect(await RedisServer.client.get(key)).toBeNull();
  });

  it('200 - verifies a signed assertion, updates it and starts a session', async () => {
    const fixture = await createFixture('login');
    const agent = newAgent();
    const options = await authenticationOptions(agent);
    const payload = {
      challengeId: options.challengeId,
      response: assertion(fixture, options),
    };

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      payload,
    );

    expect(res.statusCode).toEqual(200);
    expect(res.body.data.email).toEqual(fixture.user.email);
    expect(res.body.data.demo).toEqual(false);
    expect(res.header['set-cookie'][0]).toMatch(/_auth-btree-session=/);
    const credential = await db('webauthn_credentials')
      .where('id', fixture.credentialRowId)
      .first();
    expect(Number(credential.counter)).toEqual(1);
    expect(credential.last_used_at).not.toBeNull();
    const session = await doQueryRequest(
      agent,
      '/api/v1/user/session',
      null,
      null,
      null,
    );
    expect(session.statusCode).toEqual(200);

    const replay = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      payload,
    );
    expect(replay.statusCode).toEqual(403);
    expect(replay.body.message).toEqual('invalid passkey');
    const afterReplay = await db('webauthn_credentials')
      .where('id', fixture.credentialRowId)
      .first();
    expect(Number(afterReplay.counter)).toEqual(1);
  });

  it('403 - rejects a forged assertion without a session or counter update', async () => {
    const fixture = await createFixture('forged');
    const agent = newAgent();
    const options = await authenticationOptions(agent);
    const response = assertion(fixture, options);
    const signature = Buffer.from(response.response.signature, 'base64url');
    signature.writeUInt8(
      signature.readUInt8(signature.length - 1) ^ 1,
      signature.length - 1,
    );
    response.response.signature = signature.toString('base64url');

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      { challengeId: options.challengeId, response },
    );

    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('invalid passkey');
    const credential = await db('webauthn_credentials')
      .where('id', fixture.credentialRowId)
      .first();
    expect(Number(credential.counter)).toEqual(0);
    expect(credential.last_used_at).toBeNull();
    const session = await doQueryRequest(
      agent,
      '/api/v1/user/',
      null,
      null,
      null,
    );
    expect(session.statusCode).toEqual(401);
  });

  it('403 - rejects a user handle that does not belong to the credential owner', async () => {
    const fixture = await createFixture('handle');
    const agent = newAgent();
    const options = await authenticationOptions(agent);
    const response = assertion(fixture, options);
    response.response.userHandle = randomBytes(32).toString('base64url');

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      { challengeId: options.challengeId, response },
    );

    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('invalid passkey');
    const credential = await db('webauthn_credentials')
      .where('id', fixture.credentialRowId)
      .first();
    expect(Number(credential.counter)).toEqual(0);
    expect(credential.last_used_at).toBeNull();
  });
});

describe('passkey registration options', () => {
  it('200 - creates a stable user handle and stores the challenge in the session', async () => {
    const { user, beeId } = await createUser('options');
    const agent = await login(user);

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys/options',
      null,
      null,
      {},
    );

    expect(res.statusCode).toEqual(200);
    expect(res.body.rp.id).toEqual('localhost');
    expect(res.body.user.name).toEqual(user.email);
    expect(res.body.user.displayName).toEqual(user.email);
    expect(Buffer.from(res.body.user.id, 'base64url')).toHaveLength(32);
    expect(res.body.authenticatorSelection.residentKey).toEqual('required');
    expect(res.body.authenticatorSelection.userVerification).toEqual(
      'preferred',
    );
    expect(res.body.attestation).toEqual('none');
    expect(res.body.excludeCredentials).toEqual([]);

    const bee = await db('bees').where('id', beeId).first();
    expect(bee.webauthn_user_id).toEqual(res.body.user.id);
    const session = await sessionRecord(beeId);
    expect(session.value.passkeyChallenge).toEqual(res.body.challenge);

    const second = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys/options',
      null,
      null,
      {},
    );
    expect(second.statusCode).toEqual(200);
    expect(second.body.user.id).toEqual(res.body.user.id);
  });

  it('403 - registration options require a login newer than 15 minutes', async () => {
    const { user, beeId } = await createUser('stale');
    const agent = await login(user);
    await ageLogin(beeId);

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys/options',
      null,
      null,
      {},
    );

    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('login_required');
  });
});

describe('passkey session freshness', () => {
  it('preserves login_at when switching companies', async () => {
    const { user, beeId } = await createUser('company-switch');
    const agent = await login(user);
    const before = await sessionRecord(beeId);
    const company = await doRequest(
      agent,
      'post',
      '/api/v1/company',
      null,
      null,
      { name: 'Passkey second company' },
    );
    expect(company.statusCode).toEqual(200);

    const changed = await doRequest(
      agent,
      'patch',
      '/api/v1/user/company',
      null,
      null,
      { saved_company: company.body.id },
    );
    expect(changed.statusCode).toEqual(200);
    const after = await sessionRecord(beeId);
    expect(after.value.login_at).toEqual(before.value.login_at);
  });
});

describe('passkey management', () => {
  it('200 - lists only the session user passkey metadata', async () => {
    const fixture = await createFixture('list');
    const agent = await login(fixture.user);

    const res = await doQueryRequest(
      agent,
      '/api/v1/user/passkeys',
      null,
      null,
      null,
    );

    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: fixture.credentialRowId,
      name: 'Test passkey',
      last_used_at: null,
    });
    expect(res.body[0].created_at).toEqual(expect.any(String));
    expect(res.body[0]).not.toHaveProperty('public_key');
    expect(res.body[0]).not.toHaveProperty('credential_id');
    expect(res.body[0]).not.toHaveProperty('bee_id');
  });

  it('200 - deletes own passkey and 404 - rejects missing or foreign ids', async () => {
    const own = await createFixture('delete-own');
    const foreign = await createFixture('delete-foreign');
    const agent = await login(own.user);

    const deleted = await doRequest(
      agent,
      'delete',
      '/api/v1/user/passkeys',
      own.credentialRowId,
      null,
      {},
    );
    expect(deleted.statusCode).toEqual(200);
    expect(
      await db('webauthn_credentials').where('id', own.credentialRowId).first(),
    ).toBeUndefined();

    const missing = await doRequest(
      agent,
      'delete',
      '/api/v1/user/passkeys',
      own.credentialRowId,
      null,
      {},
    );
    expect(missing.statusCode).toEqual(404);

    const other = await doRequest(
      agent,
      'delete',
      '/api/v1/user/passkeys',
      foreign.credentialRowId,
      null,
      {},
    );
    expect(other.statusCode).toEqual(404);
    expect(
      await db('webauthn_credentials')
        .where('id', foreign.credentialRowId)
        .first(),
    ).toBeDefined();
  });
});

describe('passkey registration', () => {
  it('200 - verifies and stores a passkey, sends metadata and consumes the challenge', async () => {
    const { user, beeId } = await createUser('register');
    const agent = await login(user);
    const options = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys/options',
      null,
      null,
      {},
    );
    expect(options.statusCode).toEqual(200);
    const loginSession = await sessionRecord(beeId);
    expect(options.body.loginExpiresAt).toEqual(
      new Date(
        Date.parse(loginSession.value.login_at) + 15 * 60 * 1000,
      ).toISOString(),
    );
    const credential = registration(options.body);

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys',
      null,
      null,
      { response: credential.response, name: 'My laptop' },
    );

    expect(res.statusCode).toEqual(200);
    expect(res.body).toMatchObject({ name: 'My laptop', last_used_at: null });
    expect(res.body.id).toEqual(expect.any(Number));
    expect(res.body.created_at).toEqual(expect.any(String));
    const stored = await db('webauthn_credentials')
      .where('id', res.body.id)
      .first();
    expect(stored.bee_id).toEqual(beeId);
    expect(stored.credential_id).toEqual(credential.credentialId);
    expect(stored.public_key.length).toBeGreaterThan(0);
    expect(Number(stored.counter)).toEqual(0);
    const session = await sessionRecord(beeId);
    expect(session.value.passkeyChallenge).toBeUndefined();

    const replay = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys',
      null,
      null,
      { response: credential.response, name: 'My laptop' },
    );
    expect(replay.statusCode).toEqual(403);
    expect(replay.body.message).toEqual('invalid passkey');
    expect(
      await db('webauthn_credentials').where('bee_id', beeId),
    ).toHaveLength(1);
  });

  it.each(['[1]', '{}'])(
    '400 - rejects JSON-like passkey name %s',
    async (name) => {
      const { user, beeId } = await createUser('json-name');
      const agent = await login(user);
      const options = await doRequest(
        agent,
        'post',
        '/api/v1/user/passkeys/options',
        null,
        null,
        {},
      );
      expect(options.statusCode).toEqual(200);
      const credential = registration(options.body);

      const res = await doRequest(
        agent,
        'post',
        '/api/v1/user/passkeys',
        null,
        null,
        { response: credential.response, name },
      );

      expect(res.statusCode).toEqual(400);
      expect(
        await db('webauthn_credentials').where('bee_id', beeId),
      ).toHaveLength(0);
    },
  );

  it.each(['123', '"quoted"'])(
    '200 - accepts plain-text passkey name %s',
    async (name) => {
      const { user } = await createUser('plain-name');
      const agent = await login(user);
      const options = await doRequest(
        agent,
        'post',
        '/api/v1/user/passkeys/options',
        null,
        null,
        {},
      );
      expect(options.statusCode).toEqual(200);
      const credential = registration(options.body);

      const res = await doRequest(
        agent,
        'post',
        '/api/v1/user/passkeys',
        null,
        null,
        { response: credential.response, name },
      );

      expect(res.statusCode).toEqual(200);
      expect(res.body.name).toEqual(name);
      const list = await doQueryRequest(
        agent,
        '/api/v1/user/passkeys',
        null,
        null,
        null,
      );
      expect(list.statusCode).toEqual(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0].name).toEqual(name);
    },
  );

  it('403 - registration itself requires a fresh login', async () => {
    const { user, beeId } = await createUser('register-stale');
    const agent = await login(user);
    const options = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys/options',
      null,
      null,
      {},
    );
    expect(options.statusCode).toEqual(200);
    const credential = registration(options.body);
    await ageLogin(beeId);

    const res = await doRequest(
      agent,
      'post',
      '/api/v1/user/passkeys',
      null,
      null,
      { response: credential.response, name: 'Stale login' },
    );

    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('login_required');
    expect(
      await db('webauthn_credentials').where('bee_id', beeId),
    ).toHaveLength(0);
  });
});

describe('passkey rate limits', () => {
  it('429 - authentication options allow ten requests per IP and minute', async () => {
    const agent = newAgent();
    for (let index = 0; index < 10; index += 1) {
      const res = await doRequest(
        agent,
        'post',
        '/api/v1/auth/passkey/options',
        null,
        null,
        {},
      );
      expect(res.statusCode).toEqual(200);
    }
    const limited = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/options',
      null,
      null,
      {},
    );
    expect(limited.statusCode).toEqual(429);
  });

  it('429 - authentication verification allows ten requests per IP and minute', async () => {
    const agent = newAgent();
    for (let index = 0; index < 10; index += 1) {
      const res = await doRequest(
        agent,
        'post',
        '/api/v1/auth/passkey/verify',
        null,
        null,
        {
          challengeId: randomUUID(),
          response: {
            id: 'dW5rbm93bi1jcmVkZW50aWFs',
            rawId: 'dW5rbm93bi1jcmVkZW50aWFs',
            response: {
              clientDataJSON: 'e30',
              authenticatorData: 'e30',
              signature: 'e30',
            },
            clientExtensionResults: {},
            type: 'public-key',
          },
        },
      );
      expect(res.statusCode).toEqual(403);
    }
    const limited = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      {
        challengeId: randomUUID(),
        response: {
          id: 'dW5rbm93bi1jcmVkZW50aWFs',
          rawId: 'dW5rbm93bi1jcmVkZW50aWFs',
          response: {
            clientDataJSON: 'e30',
            authenticatorData: 'e30',
            signature: 'e30',
          },
          clientExtensionResults: {},
          type: 'public-key',
        },
      },
    );
    expect(limited.statusCode).toEqual(429);
  });
});

describe('passkey account registration', () => {
  it('200 - creates an inactive account, then activates and logs in', async () => {
    const { input, agent, options, credential, res, bee, storedCredential } =
      await registerPasskeyAccount('signup-full');

    expect(res.body.email).toEqual(input.email);
    expect(res.body.activate).toEqual(expect.any(String));
    expect(bee.state).toEqual(0);
    expect(bee.password).toBeNull();
    expect(bee.salt).toBeNull();
    expect(bee.webauthn_user_id).toEqual(options.body.options.user.id);
    expect(storedCredential).toMatchObject({
      bee_id: bee.id,
      credential_id: credential.credentialId,
      name: 'My new passkey',
    });
    expect(Number(storedCredential.counter)).toEqual(0);

    const company = await db('companies')
      .join('company_bee', 'companies.id', 'company_bee.user_id')
      .where('company_bee.bee_id', bee.id)
      .first('companies.name');
    expect(company.name).toEqual(input.name);

    const session = await doQueryRequest(
      agent,
      '/api/v1/user/',
      null,
      null,
      null,
    );
    expect(session.statusCode).toEqual(401);

    const replay = await signUpRegister(
      agent,
      options.body.challengeId,
      credential.response,
      'My new passkey',
    );
    expect(replay.statusCode).toEqual(403);
    expect(replay.body.message).toEqual('invalid passkey');
    expect(await db('bees').where('email', input.email)).toHaveLength(1);
    expect(
      await db('webauthn_credentials').where('bee_id', bee.id),
    ).toHaveLength(1);

    const confirmed = await doRequest(
      agent,
      'patch',
      '/api/v1/auth/confirm',
      null,
      null,
      { confirm: res.body.activate },
    );
    expect(confirmed.statusCode).toEqual(200);
    expect((await db('bees').where('id', bee.id).first()).state).toEqual(1);

    const loginOptions = await authenticationOptions(agent);
    const login = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/verify',
      null,
      null,
      {
        challengeId: loginOptions.challengeId,
        response: assertion(
          {
            user: { email: input.email },
            beeId: bee.id,
            credentialRowId: storedCredential.id,
            credentialId: credential.credentialId,
            userHandle: options.body.options.user.id,
            privateKey: credential.privateKey,
          },
          loginOptions,
        ),
      },
    );
    expect(login.statusCode).toEqual(200);
    expect(login.body.data.email).toEqual(input.email);
  });

  it.each(['challenge', 'origin', 'rpId'] as const)(
    '403 - rejects a wrong registration %s without creating an account',
    async (field) => {
      const input = signUpInput('signup-invalid-' + field);
      const agent = newAgent();
      const options = await signUpOptions(agent, input);
      expect(options.statusCode).toEqual(200);
      const overrides =
        field === 'challenge'
          ? { challenge: randomBytes(32).toString('base64url') }
          : field === 'origin'
            ? { origin: 'https://evil.example' }
            : { rpId: 'evil.example' };
      const credential = registration(options.body.options, overrides);

      const res = await signUpRegister(
        agent,
        options.body.challengeId,
        credential.response,
      );

      expect(res.statusCode).toEqual(403);
      expect(res.body.message).toEqual('invalid passkey');
      expect(
        await db('bees').where('email', input.email).first(),
      ).toBeUndefined();
      expect(
        await db('companies').where('name', input.name).first(),
      ).toBeUndefined();
      expect(
        await db('webauthn_credentials')
          .where('credential_id', credential.credentialId)
          .first(),
      ).toBeUndefined();
    },
  );

  it('409 - rejects a duplicate email without creating a company or credential', async () => {
    const existing = await createUser('signup-duplicate-email');
    const input = {
      ...signUpInput('signup-duplicate-email-new'),
      email: existing.user.email,
    };
    const agent = newAgent();
    const options = await signUpOptions(agent, input);
    expect(options.statusCode).toEqual(200);
    const credential = registration(options.body.options);

    const res = await signUpRegister(
      agent,
      options.body.challengeId,
      credential.response,
    );

    expect(res.statusCode).toEqual(409);
    expect(await db('bees').where('email', input.email)).toHaveLength(1);
    expect(
      await db('companies').where('name', input.name).first(),
    ).toBeUndefined();
    expect(
      await db('webauthn_credentials')
        .where('credential_id', credential.credentialId)
        .first(),
    ).toBeUndefined();
  });

  it('403 - rejects a duplicate credential and rolls back the new account', async () => {
    const existing = await createUser('signup-credential-owner');
    const input = signUpInput('signup-duplicate-credential');
    const agent = newAgent();
    const options = await signUpOptions(agent, input);
    expect(options.statusCode).toEqual(200);
    const credential = registration(options.body.options);
    await db('webauthn_credentials').insert({
      bee_id: existing.beeId,
      credential_id: credential.credentialId,
      public_key: Buffer.from('existing-key'),
      counter: 0,
      transports: JSON.stringify(['internal']),
      name: 'Existing passkey',
    });

    const res = await signUpRegister(
      agent,
      options.body.challengeId,
      credential.response,
    );

    expect(res.statusCode).toEqual(403);
    expect(res.body.message).toEqual('invalid passkey');
    expect(
      await db('bees').where('email', input.email).first(),
    ).toBeUndefined();
    expect(
      await db('companies').where('name', input.name).first(),
    ).toBeUndefined();
    const stored = await db('webauthn_credentials')
      .where('credential_id', credential.credentialId)
      .first();
    expect(stored.bee_id).toEqual(existing.beeId);
  });

  it('200 - returns registration options bound to the account details', async () => {
    const input = signUpInput('signup-options');
    const agent = newAgent();
    const res = await signUpOptions(agent, input);

    expect(res.statusCode).toEqual(200);
    expect(res.body.challengeId).toEqual(expect.any(String));
    expect(res.body.options.challenge).toEqual(expect.any(String));
    expect(res.body.options.rp).toMatchObject({
      id: 'localhost',
      name: 'b.tree',
    });
    expect(res.body.options.user).toMatchObject({
      name: input.email,
      displayName: input.email,
    });
    expect(Buffer.from(res.body.options.user.id, 'base64url')).toHaveLength(32);
    expect(res.body.options.authenticatorSelection).toMatchObject({
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'preferred',
    });

    const key = 'btree_passkey_register:' + res.body.challengeId;
    expect(await RedisServer.client.ttl(key)).toBeGreaterThan(0);
    expect(await RedisServer.client.ttl(key)).toBeLessThanOrEqual(300);
    expect(
      await db('bees').where('email', input.email).first(),
    ).toBeUndefined();
  });
});

describe('passkey account registration rate limits', () => {
  it('429 - registration options allow ten requests per IP and minute', async () => {
    const agent = newAgent();
    const input = signUpInput('signup-options-limit');
    for (let index = 0; index < 10; index += 1) {
      const res = await signUpOptions(agent, input);
      expect(res.statusCode).toEqual(200);
    }
    const limited = await signUpOptions(agent, input);
    expect(limited.statusCode).toEqual(429);
  });

  it('429 - registration verification allows ten requests per IP and minute', async () => {
    const agent = newAgent();
    const payload = {
      challengeId: randomUUID(),
      response: {
        id: 'dW5rbm93bi1jcmVkZW50aWFs',
        rawId: 'dW5rbm93bi1jcmVkZW50aWFs',
        response: {
          clientDataJSON: 'e30',
          attestationObject: 'e30',
        },
        clientExtensionResults: {},
        type: 'public-key',
      },
    };
    for (let index = 0; index < 10; index += 1) {
      const res = await doRequest(
        agent,
        'post',
        '/api/v1/auth/passkey/register',
        null,
        null,
        payload,
      );
      expect(res.statusCode).toEqual(403);
    }
    const limited = await doRequest(
      agent,
      'post',
      '/api/v1/auth/passkey/register',
      null,
      null,
      payload,
    );
    expect(limited.statusCode).toEqual(429);
  });
});

describe('passkey account recovery', () => {
  it('200 - reset sets a first password and keeps the passkey', async () => {
    const { user, beeId } = await createUser('passkey-recovery');
    const credentialId = randomBytes(32).toString('base64url');
    const userHandle = randomBytes(32).toString('base64url');
    await db('bees').where('id', beeId).update({
      password: null,
      salt: null,
      webauthn_user_id: userHandle,
    });
    await db('webauthn_credentials').insert({
      bee_id: beeId,
      credential_id: credentialId,
      public_key: Buffer.from('public-key'),
      counter: 0,
      transports: JSON.stringify(['internal']),
      name: 'Recovery passkey',
    });

    const agent = newAgent();
    const requested = await doRequest(
      agent,
      'post',
      '/api/v1/auth/reset',
      null,
      null,
      { email: user.email },
    );
    expect(requested.statusCode).toEqual(200);
    expect(requested.body.token).toEqual(expect.any(String));

    const reset = await doRequest(
      agent,
      'patch',
      '/api/v1/auth/reset',
      null,
      null,
      { key: requested.body.token, password: 'new_password' },
    );
    expect(reset.statusCode).toEqual(200);

    const stored = await db('bees').where('id', beeId).first();
    expect(stored.state).toEqual(1);
    expect(stored.password).toMatch(/^\$argon2id\$/);
    // Argon2id embeds its salt; a non-NULL salt marks a legacy wrapped hash.
    expect(stored.salt).toBeNull();
    expect(
      await db('webauthn_credentials').where('bee_id', beeId),
    ).toHaveLength(1);

    const login = await doRequest(
      agent,
      'post',
      '/api/v1/auth/login',
      null,
      null,
      { email: user.email, password: 'new_password' },
    );
    expect(login.statusCode).toEqual(200);
  });

  it('200 - reset removes a passkey from a pending account', async () => {
    const { input, bee } = await registerPasskeyAccount(
      'passkey-pending-recovery',
    );
    const agent = newAgent();
    const requested = await doRequest(
      agent,
      'post',
      '/api/v1/auth/reset',
      null,
      null,
      { email: input.email },
    );
    expect(requested.statusCode).toEqual(200);
    expect(requested.body.token).toEqual(expect.any(String));

    const reset = await doRequest(
      agent,
      'patch',
      '/api/v1/auth/reset',
      null,
      null,
      { key: requested.body.token, password: 'new_password' },
    );
    expect(reset.statusCode).toEqual(200);

    const stored = await db('bees').where('id', bee.id).first();
    expect(stored.state).toEqual(1);
    expect(stored.password).toMatch(/^\$argon2id\$/);
    expect(
      await db('webauthn_credentials').where('bee_id', bee.id),
    ).toHaveLength(0);
  });
});
