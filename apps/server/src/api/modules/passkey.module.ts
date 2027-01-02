import { randomBytes, randomUUID } from 'node:crypto';

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { FastifyRequest } from 'fastify';
import httpErrors from 'http-errors';

import { frontend } from '../../config/environment.config.js';
import { RedisServer } from '../../servers/redis.server.js';
import type { Database } from '../../types/database.types.js';
import { redisValueToString } from '../utils/redis.util.js';

const AUTHENTICATION_CHALLENGE_PREFIX = 'btree_passkey_auth:';
const REGISTRATION_CHALLENGE_PREFIX = 'btree_passkey_register:';
const CHALLENGE_TTL_SECONDS = 5 * 60;
const FRESH_LOGIN_MS = 15 * 60 * 1000;

function frontendURL() {
  if (!frontend) throw new Error('FRONTEND is required for passkey login');
  return new URL(frontend);
}

export function getRpID() {
  return frontendURL().hostname;
}

export function getExpectedOrigin() {
  return frontendURL().origin;
}

function parseTransports(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  if (typeof value !== 'string' || !value) return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : undefined;
  } catch {
    return undefined;
  }
}

export function requireFreshPasskeyLogin(req: FastifyRequest): number {
  const loginAt = req.session.login_at
    ? Date.parse(req.session.login_at)
    : Number.NaN;
  if (!Number.isFinite(loginAt) || Date.now() - loginAt > FRESH_LOGIN_MS) {
    throw httpErrors.Forbidden('login_required');
  }
  return loginAt + FRESH_LOGIN_MS;
}

export async function createAuthenticationOptions() {
  const options = await generateAuthenticationOptions({
    rpID: getRpID(),
    allowCredentials: [],
    userVerification: 'preferred',
  });
  const challengeId = randomUUID();
  await RedisServer.client.setEx(
    AUTHENTICATION_CHALLENGE_PREFIX + challengeId,
    CHALLENGE_TTL_SECONDS,
    options.challenge,
  );
  return { challengeId, options };
}

export async function consumeAuthenticationChallenge(challengeId: string) {
  const challenge = await RedisServer.client.getDel(
    AUTHENTICATION_CHALLENGE_PREFIX + challengeId,
  );
  return challenge === null ? null : redisValueToString(challenge);
}

export type PasskeySignUpInput = {
  email: string;
  name: string;
  lang: string;
  newsletter: boolean;
  source: string;
};

export async function createPasskeySignUpOptions(input: PasskeySignUpInput) {
  const userHandle = randomBytes(32).toString('base64url');
  const options = await generateRegistrationOptions({
    rpName: 'b.tree',
    rpID: getRpID(),
    userName: input.email,
    userDisplayName: input.email,
    userID: new Uint8Array(Buffer.from(userHandle, 'base64url')),
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'preferred',
    },
  });
  const challengeId = randomUUID();
  await RedisServer.client.setEx(
    REGISTRATION_CHALLENGE_PREFIX + challengeId,
    CHALLENGE_TTL_SECONDS,
    JSON.stringify({
      challenge: options.challenge,
      userHandle,
      input,
    }),
  );
  return { challengeId, options };
}

export type PendingPasskeySignUp = {
  challenge: string;
  userHandle: string;
  input: PasskeySignUpInput;
};

export async function consumePasskeySignUpChallenge(challengeId: string) {
  const value = await RedisServer.client.getDel(
    REGISTRATION_CHALLENGE_PREFIX + challengeId,
  );
  if (value === null) return null;
  try {
    return JSON.parse(redisValueToString(value)) as PendingPasskeySignUp;
  } catch {
    return null;
  }
}

export async function createPasskeyRegistrationOptions(
  db: Database,
  beeId: number,
) {
  const user = await db
    .selectFrom('bees')
    .select(['email', 'webauthn_user_id'])
    .where('id', '=', beeId)
    .executeTakeFirst();
  if (!user?.email) throw httpErrors.NotFound();

  let userHandle = user.webauthn_user_id;
  if (!userHandle) {
    const candidate = randomBytes(32).toString('base64url');
    await db
      .updateTable('bees')
      .set({ webauthn_user_id: candidate })
      .where('id', '=', beeId)
      .where('webauthn_user_id', 'is', null)
      .execute();
    userHandle = (
      await db
        .selectFrom('bees')
        .select('webauthn_user_id')
        .where('id', '=', beeId)
        .executeTakeFirstOrThrow()
    ).webauthn_user_id;
  }
  if (!userHandle) throw httpErrors.InternalServerError('Missing user handle');

  const existing = await db
    .selectFrom('webauthn_credentials')
    .select(['credential_id', 'transports'])
    .where('bee_id', '=', beeId)
    .execute();
  return generateRegistrationOptions({
    rpName: 'b.tree',
    rpID: getRpID(),
    userName: user.email,
    userDisplayName: user.email,
    userID: new Uint8Array(Buffer.from(userHandle, 'base64url')),
    attestationType: 'none',
    excludeCredentials: existing.map((credential) => ({
      id: credential.credential_id,
      transports: parseTransports(credential.transports),
    })),
    authenticatorSelection: {
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'preferred',
    },
  });
}

export async function verifyPasskeyRegistrationCredential(
  expectedChallenge: string,
  response: RegistrationResponseJSON,
) {
  let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: getExpectedOrigin(),
      expectedRPID: getRpID(),
      requireUserVerification: true,
    });
  } catch {
    throw httpErrors.Forbidden('invalid passkey');
  }
  if (!verification.verified) {
    throw httpErrors.Forbidden('invalid passkey');
  }

  const credential = verification.registrationInfo.credential;
  if (credential.id !== response.id) {
    throw httpErrors.Forbidden('invalid passkey');
  }
  return credential;
}

export async function verifyPasskeyRegistration(
  db: Database,
  beeId: number,
  expectedChallenge: string,
  response: RegistrationResponseJSON,
  name: string,
) {
  const credential = await verifyPasskeyRegistrationCredential(
    expectedChallenge,
    response,
  );
  const existing = await db
    .selectFrom('webauthn_credentials')
    .select('id')
    .where('credential_id', '=', credential.id)
    .executeTakeFirst();
  if (existing) throw httpErrors.Forbidden('invalid passkey');

  const inserted = await db
    .insertInto('webauthn_credentials')
    .values({
      bee_id: beeId,
      credential_id: credential.id,
      public_key: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: JSON.stringify(credential.transports ?? []),
      name,
    })
    .executeTakeFirstOrThrow();
  return Number(inserted.insertId);
}

export async function verifyPasskeyAuthentication(
  db: Database,
  challengeId: string,
  response: AuthenticationResponseJSON,
) {
  const expectedChallenge = await consumeAuthenticationChallenge(challengeId);
  if (!expectedChallenge) throw httpErrors.Forbidden('invalid passkey');

  const stored = await db
    .selectFrom('webauthn_credentials')
    .innerJoin('bees', 'bees.id', 'webauthn_credentials.bee_id')
    .select([
      'webauthn_credentials.id',
      'webauthn_credentials.bee_id',
      'webauthn_credentials.credential_id',
      'webauthn_credentials.public_key',
      'webauthn_credentials.counter',
      'webauthn_credentials.transports',
      'bees.webauthn_user_id',
    ])
    .where('webauthn_credentials.credential_id', '=', response.id)
    .executeTakeFirst();
  if (!stored) throw httpErrors.Forbidden('invalid passkey');
  if (
    !stored.webauthn_user_id ||
    response.response.userHandle !== stored.webauthn_user_id
  ) {
    throw httpErrors.Forbidden('invalid passkey');
  }

  let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: getExpectedOrigin(),
      expectedRPID: getRpID(),
      credential: {
        id: stored.credential_id,
        publicKey: new Uint8Array(stored.public_key),
        counter: stored.counter,
        transports: parseTransports(stored.transports),
      },
      requireUserVerification: true,
    });
  } catch {
    throw httpErrors.Forbidden('invalid passkey');
  }
  if (!verification.verified) {
    throw httpErrors.Forbidden('invalid passkey');
  }

  await db
    .updateTable('webauthn_credentials')
    .set({
      counter: verification.authenticationInfo.newCounter,
      last_used_at: new Date(),
    })
    .where('id', '=', stored.id)
    .execute();
  return stored.bee_id;
}
