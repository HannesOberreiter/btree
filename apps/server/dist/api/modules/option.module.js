import { sql } from 'kysely';
import { optionTableSchema } from '../schemas/option.schema.js';
export const optionTables = optionTableSchema.options;
const orderColumns = {
    id: 'id',
    name: 'name',
    favorite: 'favorite',
    modus: 'modus',
    created_at: 'created_at',
    updated_at: 'updated_at',
};
const unitTables = new Set([
    'charge_types',
    'feed_types',
    'treatment_types',
    'harvest_types',
]);
function unitValues(table, input) {
    return unitTables.has(table) && input.unit !== undefined
        ? { unit: input.unit }
        : {};
}
function breedingValues(table, input) {
    return table === 'harvest_types' && input.breeding_section !== undefined
        ? { breeding_section: input.breeding_section }
        : {};
}
function commonValues(input) {
    return {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.modus !== undefined && { modus: input.modus }),
        ...(input.favorite !== undefined && { favorite: input.favorite }),
    };
}
function applyListOptions(query, input) {
    let result = query;
    if (input.modus !== undefined && input.modus !== null) {
        result = result.where('modus', '=', input.modus);
    }
    if (input.order) {
        const fields = Array.isArray(input.order) ? input.order : [input.order];
        fields.forEach((field, index) => {
            const direction = Array.isArray(input.direction)
                ? input.direction[index]
                : input.direction;
            result = result.orderBy(orderColumns[field], direction ?? 'asc');
        });
    }
    return result.execute();
}
function listCommonOptions(db, table, companyId, input) {
    const query = db
        .selectFrom(table)
        .selectAll()
        .where('user_id', '=', companyId);
    return applyListOptions(query, input);
}
function listChargeTypes(db, companyId, input) {
    const query = db
        .selectFrom('charge_types')
        .leftJoin('charge_stocks', 'charge_stocks.type_id', 'charge_types.id')
        .selectAll('charge_types')
        .select(sql `
        CASE WHEN charge_stocks.type_id IS NOT NULL THEN JSON_OBJECT(
          'sum', charge_stocks.sum,
          'sum_in', charge_stocks.sum_in,
          'sum_out', charge_stocks.sum_out,
          'type_id', charge_stocks.type_id,
          'user_id', charge_stocks.user_id
        ) ELSE NULL END
      `.as('stock'))
        .where('charge_types.user_id', '=', companyId);
    return applyListOptions(query, input);
}
function listTreatmentVets(db, companyId, input) {
    const query = db
        .selectFrom('treatment_vets')
        .selectAll()
        .where('user_id', '=', companyId);
    return applyListOptions(query, input);
}
export function listOptions(db, table, companyId, input) {
    if (table === 'charge_types') {
        return listChargeTypes(db, companyId, input);
    }
    if (table === 'treatment_vets') {
        return listTreatmentVets(db, companyId, input);
    }
    return listCommonOptions(db, table, companyId, input);
}
export async function updateOptions(db, table, companyId, ids, input) {
    if (table === 'charge_types' ||
        table === 'feed_types' ||
        table === 'treatment_types' ||
        table === 'harvest_types') {
        const result = await db
            .updateTable(table)
            .set({
            ...commonValues(input),
            ...unitValues(table, input),
            ...breedingValues(table, input),
        })
            .where('id', 'in', ids)
            .where('user_id', '=', companyId)
            .executeTakeFirst();
        return Number(result.numUpdatedRows);
    }
    if (table === 'treatment_vets') {
        const result = await db
            .updateTable(table)
            .set({
            ...commonValues(input),
            ...(input.note !== undefined && { note: input.note }),
        })
            .where('id', 'in', ids)
            .where('user_id', '=', companyId)
            .executeTakeFirst();
        return Number(result.numUpdatedRows);
    }
    const result = await db
        .updateTable(table)
        .set(commonValues(input))
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    return Number(result.numUpdatedRows);
}
export async function createOption(db, table, companyId, input) {
    return db.transaction().execute(async (trx) => {
        if (input.favorite === true) {
            await trx
                .updateTable(table)
                .set({ favorite: false })
                .where('user_id', '=', companyId)
                .execute();
        }
        if (table === 'charge_types') {
            const inserted = await trx
                .insertInto(table)
                .values({
                ...commonValues(input),
                unit: input.unit ?? null,
                user_id: companyId,
            })
                .executeTakeFirstOrThrow();
            return trx
                .selectFrom(table)
                .selectAll()
                .where('id', '=', Number(inserted.insertId))
                .executeTakeFirstOrThrow();
        }
        if (table === 'treatment_vets') {
            const inserted = await trx
                .insertInto(table)
                .values({
                ...commonValues(input),
                note: input.note ?? null,
                user_id: companyId,
            })
                .executeTakeFirstOrThrow();
            return trx
                .selectFrom(table)
                .selectAll()
                .where('id', '=', Number(inserted.insertId))
                .executeTakeFirstOrThrow();
        }
        const inserted = await trx
            .insertInto(table)
            .values({
            ...commonValues(input),
            ...unitValues(table, input),
            ...breedingValues(table, input),
            name: input.name,
            user_id: companyId,
        })
            .executeTakeFirstOrThrow();
        return trx
            .selectFrom(table)
            .selectAll()
            .where('id', '=', Number(inserted.insertId))
            .executeTakeFirstOrThrow();
    });
}
export async function updateOptionStatus(db, table, companyId, ids, status) {
    const result = await db
        .updateTable(table)
        .set({ modus: status })
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    return Number(result.numUpdatedRows);
}
export function updateFavoriteOption(db, table, companyId, ids) {
    return db.transaction().execute(async (trx) => {
        await trx
            .updateTable(table)
            .set({ favorite: false })
            .where('user_id', '=', companyId)
            .execute();
        const result = await trx
            .updateTable(table)
            .set({ favorite: true })
            .where('id', 'in', ids)
            .where('user_id', '=', companyId)
            .executeTakeFirst();
        return Number(result.numUpdatedRows);
    });
}
export function getOptionsByIds(db, table, companyId, ids) {
    return db
        .selectFrom(table)
        .selectAll()
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .execute();
}
export async function deleteOptions(db, table, companyId, ids) {
    const result = await db
        .deleteFrom(table)
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    return Number(result.numDeletedRows);
}
