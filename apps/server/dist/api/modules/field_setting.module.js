import { sql } from 'kysely';
export async function getFieldSettings(db, beeId) {
    const result = await db
        .selectFrom('field_settings')
        .select(sql `field_settings.settings`.as('settings'))
        .where('bee_id', '=', beeId)
        .executeTakeFirst();
    return result ?? false;
}
export async function saveFieldSettings(db, beeId, body) {
    const settings = JSON.stringify(body.settings);
    await db.transaction().execute(async (trx) => {
        const current = await trx
            .selectFrom('field_settings')
            .select('id')
            .where('bee_id', '=', beeId)
            .executeTakeFirst();
        if (current) {
            await trx
                .updateTable('field_settings')
                .set({ settings })
                .where('bee_id', '=', beeId)
                .execute();
        }
        else {
            await trx
                .insertInto('field_settings')
                .values({ bee_id: beeId, settings })
                .execute();
        }
    });
    return body.settings;
}
