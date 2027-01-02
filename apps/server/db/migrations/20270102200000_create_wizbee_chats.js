/**
 * Saved WizBee chats, private to their owner. The questions in
 * `wizbee_requests` are cleared: nothing reads them, and the chats replace
 * them. The column stays, because the previous server version writes it
 * during a deploy.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await knex.schema.createTable('wizbee_chats', (t) => {
    t.increments('id').primary().unsigned();
    t.string('uuid', 36).notNullable().comment('Chosen by the client');
    t.integer('bee_id').unsigned().notNullable().comment('Owner');
    t.foreign('bee_id')
      .references('bees.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.integer('user_id').unsigned().notNullable().comment('Company');
    t.foreign('user_id')
      .references('companies.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.string('title', 80).notNullable();
    t.json('messages').notNullable().comment('JSON array of chat messages');
    t.timestamp('last_activity').notNullable().defaultTo(knex.fn.now()).index();
    t.unique(['bee_id', 'user_id', 'uuid']);
  });
  await knex('wizbee_requests')
    .whereNotNull('user_request')
    .update({ user_request: null });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('wizbee_chats');
}
