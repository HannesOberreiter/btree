import { createHmac } from 'node:crypto';

import { randomInt } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { create } from 'altcha-lib/frameworks/fastify';

import { sessionSecret } from '../../config/environment.config.js';
import { RedisServer } from '../../servers/redis.server.js';

/** A challenge expires after this time. */
const CHALLENGE_SECONDS = 10 * 60;
/**
 * Redis keeps a used challenge longer than the challenge is valid, so that
 * nobody can use a solution two times.
 */
const USED_SECONDS = CHALLENGE_SECONDS + 5 * 60;

/**
 * Derives a secret from the session secret, so that the captcha needs no
 * secret of its own in the environment.
 */
function derivedSecret(label: string) {
  return createHmac('sha256', sessionSecret).update(label).digest('hex');
}

/**
 * Self-hosted ALTCHA proof of work for the demo login. The values of cost
 * and counter are the defaults of the altcha-lib documentation.
 */
export const demoCaptcha = create({
  createChallengeParameters: () => ({
    algorithm: 'PBKDF2/SHA-256',
    cost: 5_000,
    counter: randomInt(5_000, 10_000),
    expiresAt: new Date(Date.now() + CHALLENGE_SECONDS * 1000),
  }),
  deriveKey,
  hmacSignatureSecret: derivedSecret('altcha-signature'),
  hmacKeySignatureSecret: derivedSecret('altcha-key-signature'),
  store: {
    get: (key: string) => RedisServer.client.get(`altcha:${key}`),
    set: (key: string) =>
      RedisServer.client.set(`altcha:${key}`, '1', {
        expiration: { type: 'EX', value: USED_SECONDS },
      }),
    setIfAbsent: async (key: string) =>
      (await RedisServer.client.set(`altcha:${key}`, '1', {
        expiration: { type: 'EX', value: USED_SECONDS },
        condition: 'NX',
      })) === 'OK',
  },
});
