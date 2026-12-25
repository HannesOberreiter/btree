const entityTypes = ['apiary', 'hive', 'checkup', 'treatment', 'feed', 'queen'];

/**
 * User-managed tags of a company. `types` is a JSON array of the entity
 * types that a tag applies to. `tag_links` connects a tag to one entity
 * row. The entity columns are polymorphic, so they have no foreign key;
 * the code removes the links of hard-deleted entities.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await knex.schema.createTable('tags', (t) => {
    t.increments('id').primary().unsigned();
    t.string('name', 45).notNullable();
    t.string('color', 7).nullable().defaultTo(null).comment('Hex color');
    t.json('types').notNullable().comment('JSON array of entity types');
    t.boolean('modus').notNullable().defaultTo(1);
    t.integer('user_id').unsigned().notNullable().comment('Company');
    t.foreign('user_id')
      .references('companies.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.timestamps(true, true);
    t.unique(['user_id', 'name']);
  });
  await knex.schema.createTable('tag_links', (t) => {
    t.increments('id').primary().unsigned();
    t.integer('tag_id').unsigned().notNullable();
    t.foreign('tag_id')
      .references('tags.id')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    t.enu('entity_type', entityTypes).notNullable();
    t.integer('entity_id').unsigned().notNullable();
    t.unique(['tag_id', 'entity_type', 'entity_id']);
    t.index(['entity_type', 'entity_id']);
  });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists('tag_links');
  await knex.schema.dropTableIfExists('tags');
}
