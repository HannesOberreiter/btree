/**
 * Passkeys are owned by a beekeeper account, not by a company workspace.
 * The ASCII, case-sensitive credential id matches base64url and keeps the
 * unique index within MariaDB's index size limit.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await knex.schema.alterTable('bees', (t) => {
    t.string('webauthn_user_id', 64).nullable().unique();
  });

  await knex.schema.createTable('webauthn_credentials', (t) => {
    t.increments('id').primary().unsigned();
    t.integer('bee_id').unsigned().notNullable();
    t.foreign('bee_id')
      .references('bees.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.index(['bee_id']);
    t.string('credential_id', 1364).notNullable().collate('ascii_bin').unique();
    t.specificType('public_key', 'BLOB').notNullable();
    t.bigInteger('counter').unsigned().notNullable().defaultTo(0);
    t.string('transports', 255).nullable();
    t.string('name', 64).notNullable();
    t.timestamp('created_at').nullable().defaultTo(knex.fn.now());
    t.timestamp('last_used_at').nullable();
  });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('webauthn_credentials');
  await knex.schema.alterTable('bees', (t) => {
    t.dropUnique(['webauthn_user_id']);
    t.dropColumn('webauthn_user_id');
  });
}
