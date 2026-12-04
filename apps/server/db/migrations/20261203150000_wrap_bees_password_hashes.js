import { hash } from '@node-rs/argon2';

// Same values as ARGON2ID_OPTIONS in src/api/utils/password.util.ts.
// algorithm 2 is argon2id.
const ARGON2ID_OPTIONS = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const LEGACY_HASH = /^[0-9a-f]{128}$/;

/**
 * Wraps every legacy password hash, sha512_hex(sha512_hex(password) + salt),
 * in argon2id. The salt stays, because verification still needs the legacy
 * hash as the argon2id input. A successful login then stores plain argon2id
 * and sets the salt to NULL.
 *
 * Rows with a salt but no legacy hash, such as invited users with a random
 * placeholder password, stay as they are.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await knex.schema.alterTable('bees', (t) => {
    t.string('password', 255).nullable().alter();
  });

  const rows = await knex('bees')
    .select('id', 'password')
    .whereNotNull('password')
    .whereNotNull('salt')
    .whereNot('salt', '');
  for (const row of rows) {
    if (!LEGACY_HASH.test(row.password)) continue;
    const wrapped = await hash(row.password, ARGON2ID_OPTIONS);
    await knex('bees')
      .where({ id: row.id, password: row.password })
      .update({ password: wrapped });
  }
}

/**
 * Does nothing. The wrapping cannot be undone without the passwords, and
 * code from before this migration cannot verify wrapped hashes. The column
 * stays at 255, so a shorter column cannot cut off a stored hash. Roll back
 * by restoring the bees table from a backup.
 *
 * @returns { Promise<void> }
 */
export async function down() {}
