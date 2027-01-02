const TABLES = ['federated_credentials', 'field_settings'];

/** One ALTER TABLE, so the table is never without the foreign key. */
function setDeleteRule(knex, table, rule) {
  return knex.raw(`
    ALTER TABLE ${table}
      DROP FOREIGN KEY ${table}_bee_id_foreign,
      ADD CONSTRAINT ${table}_bee_id_foreign
        FOREIGN KEY (bee_id) REFERENCES bees (id)
        ON DELETE ${rule} ON UPDATE CASCADE
  `);
}

/**
 * The Google and Apple logins and the field settings belong to one account,
 * so delete them with the account. With SET NULL, the mail address and the
 * provider id of a deleted account stayed, and the login with the same Google
 * or Apple account found the old row without an account and failed.
 *
 * The rule changes first, so that no account delete adds a row without an
 * account after the cleanup of the old rows. Safe to run again.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  for (const table of TABLES) {
    await setDeleteRule(knex, table, 'CASCADE');
    await knex(table).whereNull('bee_id').delete();
  }
}

/**
 * The deleted rows without an account do not come back.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  for (const table of TABLES) await setDeleteRule(knex, table, 'SET NULL');
}
