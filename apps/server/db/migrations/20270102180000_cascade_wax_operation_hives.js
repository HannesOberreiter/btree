/**
 * A wax operation link to a hive is owned by both sides, so delete it with the
 * hive, like the other records of a hive. The RESTRICT rule blocked the hard
 * delete of the hive and rolled back the complete nightly cleanup. The wax
 * operation itself stays, so the wax stock does not change.
 *
 * One ALTER TABLE, so the table is never without the foreign key.
 */
function setDeleteRule(knex, rule) {
  return knex.raw(`
    ALTER TABLE wax_operation_hives
      DROP FOREIGN KEY wax_operation_hives_hive_id_foreign,
      ADD CONSTRAINT wax_operation_hives_hive_id_foreign
        FOREIGN KEY (hive_id) REFERENCES hives (id)
        ON DELETE ${rule} ON UPDATE CASCADE
  `);
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
  await setDeleteRule(knex, 'CASCADE');
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
  await setDeleteRule(knex, 'RESTRICT');
}
