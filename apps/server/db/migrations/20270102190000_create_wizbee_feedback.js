/**
 * `wizbee_daily_stats` has anonymous counts: no user, no company and no text
 * of a chat. `wizbee_feedback` has the chats that users send on purpose.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await knex.schema.createTable('wizbee_daily_stats', (t) => {
    t.increments('id').primary().unsigned();
    t.date('day').notNullable();
    t.string('metric', 20).notNullable();
    t.string('topic', 20).notNullable();
    t.string('language', 5).notNullable();
    t.string('detail', 80)
      .notNullable()
      .comment('Result, rating, or tool name with error code');
    t.integer('total').unsigned().notNullable().defaultTo(0);
    t.unique(['day', 'metric', 'topic', 'language', 'detail'], {
      indexName: 'wizbee_daily_stats_unique',
    });
  });
  await knex.schema.createTable('wizbee_feedback', (t) => {
    t.increments('id').primary().unsigned();
    t.integer('bee_id').unsigned().notNullable().comment('Sender');
    t.foreign('bee_id')
      .references('bees.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.integer('user_id').unsigned().notNullable().comment('Company');
    t.foreign('user_id')
      .references('companies.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.string('topic', 20).notNullable();
    t.string('language', 5).notNullable();
    t.text('comment').nullable();
    t.json('messages').notNullable().comment('JSON array of role and content');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now()).index();
  });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('wizbee_feedback');
  await knex.schema.dropTableIfExists('wizbee_daily_stats');
}
