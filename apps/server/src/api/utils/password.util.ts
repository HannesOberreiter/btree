import { createHash, timingSafeEqual } from 'node:crypto';

import { hash, verify } from '@node-rs/argon2';

/**
 * argon2id with the OWASP baseline: 19 MiB memory, 2 iterations, 1 lane.
 * The migration 20261203150000_wrap_bees_password_hashes uses the same
 * values. `algorithm: 2` is argon2id; the package exports the value only as
 * an ambient const enum.
 */
const ARGON2ID_OPTIONS = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const LEGACY_HASH = /^[0-9a-f]{128}$/;

/**
 * The hash before argon2id: sha512_hex(sha512_hex(password) + salt).
 */
function legacySha512(password: string, salt: string) {
  const inner = createHash('sha512').update(password).digest('hex');
  return createHash('sha512')
    .update(inner + salt)
    .digest('hex');
}

/**
 * Hashes a password for storage. The salt column must be set to NULL with
 * it: argon2id keeps its own salt in the hash string, and a non-NULL salt
 * marks a wrapped legacy hash.
 */
export async function hashPassword(password: string) {
  return {
    password: await hash(password, ARGON2ID_OPTIONS),
    salt: null,
  };
}

/**
 * Checks a password against the stored `bees.password` and `bees.salt`.
 * Three formats exist:
 * - argon2id, salt NULL: argon2id(password).
 * - argon2id, salt set: a legacy hash wrapped by the migration,
 *   argon2id(legacySha512(password, salt)).
 * - 128 hex characters, salt set: the legacy hash itself.
 * `needsRehash` is true when the password is valid but not stored as plain
 * argon2id.
 */
export async function verifyPassword(
  password: string,
  storedPassword: string | null | undefined,
  salt: string | null | undefined,
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedPassword) return { valid: false, needsRehash: false };

  if (storedPassword.startsWith('$argon2id$')) {
    const input = salt ? legacySha512(password, salt) : password;
    let valid = false;
    try {
      valid = await verify(storedPassword, input);
    } catch {
      valid = false;
    }
    return { valid, needsRehash: valid && Boolean(salt) };
  }

  if (salt && LEGACY_HASH.test(storedPassword)) {
    const valid = timingSafeEqual(
      Buffer.from(legacySha512(password, salt), 'hex'),
      Buffer.from(storedPassword, 'hex'),
    );
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}
