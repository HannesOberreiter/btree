import httpErrors from 'http-errors';
import { sql } from 'kysely';
import { lockChargeLedger } from './charge.module.js';
import { requireChargeTypeOwnership } from './ownership.module.js';
const taskLinkColumns = {
    feeds: 'feed_id',
    treatments: 'treatment_id',
    harvests: 'harvest_id',
    checkups: 'checkup_id',
};
const recipeTypeColumns = {
    feed_types: 'feed_type_id',
    treatment_types: 'treatment_type_id',
    harvest_types: 'harvest_type_id',
    checkup_types: 'checkup_type_id',
};
const taskTypeTables = {
    feeds: 'feed_types',
    treatments: 'treatment_types',
    harvests: 'harvest_types',
    checkups: 'checkup_types',
};
const maxChargeAmount = 99_999.99;
function inTransaction(db, write) {
    return db.isTransaction ? write(db) : db.transaction().execute(write);
}
function linkValues(table, taskId) {
    return {
        feed_id: table === 'feeds' ? taskId : null,
        treatment_id: table === 'treatments' ? taskId : null,
        harvest_id: table === 'harvests' ? taskId : null,
        checkup_id: table === 'checkups' ? taskId : null,
    };
}
function recipeTypeValues(table, typeId) {
    return {
        feed_type_id: table === 'feed_types' ? typeId : null,
        treatment_type_id: table === 'treatment_types' ? typeId : null,
        harvest_type_id: table === 'harvest_types' ? typeId : null,
        checkup_type_id: table === 'checkup_types' ? typeId : null,
    };
}
async function taskStates(db, table, companyId, ids) {
    const states = new Map();
    if (ids.length === 0)
        return states;
    const rows = await db
        .selectFrom(table)
        .select([
        'id',
        'type_id',
        'date',
        'done',
        'deleted',
        'deleted_at',
        table === 'checkups'
            ? sql `NULL`.as('amount')
            : sql `CAST(amount AS DOUBLE)`.as('amount'),
    ])
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .execute();
    for (const row of rows) {
        states.set(row.id, {
            id: row.id,
            type_id: row.type_id,
            amount: row.amount,
            date: row.date,
            done: Boolean(row.done),
            deleted: Boolean(row.deleted),
            deleted_at: row.deleted_at,
        });
    }
    return states;
}
async function linkedTaskIds(db, table, ids) {
    if (ids.length === 0)
        return new Set();
    const column = taskLinkColumns[table];
    const rows = await db
        .selectFrom('charges')
        .select(sql `${sql.ref(column)}`.as('task_id'))
        .where(column, 'in', ids)
        .execute();
    return new Set(rows.map((row) => row.task_id));
}
function roundAmount(value) {
    const amount = Math.round(value * 100) / 100;
    if (amount > maxChargeAmount) {
        throw httpErrors.BadRequest(`Stock booking amount ${amount} is above the maximum ${maxChargeAmount}`);
    }
    return amount;
}
async function recipeBookings(db, table, companyId, tasks) {
    const typeIds = [
        ...new Set(tasks.flatMap((task) => (task.type_id ? [task.type_id] : []))),
    ];
    if (typeIds.length === 0)
        return [];
    const column = recipeTypeColumns[taskTypeTables[table]];
    const lines = await db
        .selectFrom('task_type_stock_lines')
        .select([
        sql `${sql.ref(column)}`.as('type_id'),
        'charge_type_id',
        'kind',
        'mode',
        sql `CAST(factor AS DOUBLE)`.as('factor'),
    ])
        .where(column, 'in', typeIds)
        .where('user_id', '=', companyId)
        .orderBy('id')
        .execute();
    const bookings = [];
    for (const task of tasks) {
        for (const line of lines) {
            if (line.type_id !== task.type_id)
                continue;
            const quantity = line.mode === 'per_hive'
                ? line.factor
                : task.amount === null
                    ? 0
                    : line.factor * task.amount;
            const amount = roundAmount(quantity);
            if (amount <= 0)
                continue;
            bookings.push({
                task,
                charge_type_id: line.charge_type_id,
                kind: line.kind === 'in' ? 'in' : 'out',
                amount,
            });
        }
    }
    return bookings;
}
async function listBookings(db, companyId, tasks, lines) {
    for (const chargeTypeId of new Set(lines.map((line) => line.charge_type_id)))
        await requireChargeTypeOwnership(db, chargeTypeId, companyId);
    const bookings = [];
    for (const task of tasks) {
        for (const line of lines) {
            const amount = roundAmount(line.amount);
            if (amount <= 0)
                continue;
            bookings.push({
                task,
                charge_type_id: line.charge_type_id,
                kind: line.kind,
                amount,
            });
        }
    }
    return bookings;
}
/**
 * Replace the stock bookings of the given task rows. Done tasks book from
 * `lines` when given, otherwise from the recipe of their task type. Call it
 * inside a transaction after `lockChargeLedger`.
 */
export async function syncTaskStock(db, table, actor, ids, lines) {
    if (ids.length === 0)
        return;
    await db
        .deleteFrom('charges')
        .where(taskLinkColumns[table], 'in', ids)
        .where('user_id', '=', actor.companyId)
        .execute();
    const states = await taskStates(db, table, actor.companyId, ids);
    const tasks = [...states.values()].filter((task) => task.done);
    if (tasks.length === 0)
        return;
    const bookings = lines === undefined
        ? await recipeBookings(db, table, actor.companyId, tasks)
        : await listBookings(db, actor.companyId, tasks, lines);
    if (bookings.length === 0)
        return;
    // The task type name is the description of the booking.
    const typeIds = [...new Set(tasks.flatMap((task) => task.type_id ?? []))];
    const typeNames = new Map(typeIds.length === 0
        ? []
        : (await db
            .selectFrom(taskTypeTables[table])
            .select(['id', 'name'])
            .where('id', 'in', typeIds)
            .where('user_id', '=', actor.companyId)
            .execute()).map((row) => [row.id, row.name]));
    await db
        .insertInto('charges')
        .values(bookings.map((booking) => ({
        name: booking.task.type_id === null
            ? null
            : (typeNames.get(booking.task.type_id) ?? null),
        kind: booking.kind,
        type_id: booking.charge_type_id,
        amount: booking.amount,
        date: booking.task.date,
        deleted: booking.task.deleted,
        deleted_at: booking.task.deleted_at,
        user_id: actor.companyId,
        bee_id: actor.beeId,
        ...linkValues(table, booking.task.id),
        ...(actor.isLlm && { ai_created_at: new Date() }),
    })))
        .execute();
}
/** Copy date and soft delete state of the tasks to their bookings. */
async function followTaskStock(db, table, actor, ids) {
    if (ids.length === 0)
        return;
    const link = sql.ref(`charges.${taskLinkColumns[table]}`);
    await sql `
    UPDATE charges
    INNER JOIN ${sql.table(table)} AS task ON task.id = ${link}
    SET charges.date = task.date,
      charges.deleted = task.deleted,
      charges.deleted_at = task.deleted_at,
      charges.edit_id = ${actor.beeId}
    WHERE charges.user_id = ${actor.companyId}
      AND ${link} IN (${sql.join(ids)})
  `.execute(db);
}
/** Lock the stock ledger before a task create runs. */
export function lockTaskStock(db, actor) {
    return lockChargeLedger(db, actor.companyId);
}
/**
 * Run a task update and adjust the stock bookings of the changed rows:
 * - `lines` given: book from the list.
 * - `done` changed: book from the recipe, or remove the bookings.
 * - amount or type changed on a task with bookings: book from the recipe.
 * - only date or soft delete changed: the bookings follow.
 */
export function updateWithTaskStock(db, table, actor, ids, lines, write) {
    return inTransaction(db, async (trx) => {
        await lockChargeLedger(trx, actor.companyId);
        const before = await taskStates(trx, table, actor.companyId, ids);
        const result = await write(trx);
        const after = await taskStates(trx, table, actor.companyId, ids);
        const linked = await linkedTaskIds(trx, table, [...after.keys()]);
        const recalculate = [];
        const follow = [];
        for (const [id, now] of after) {
            const old = before.get(id);
            if (!old)
                continue;
            // A type change books from the new recipe, also without bookings.
            if (lines !== undefined ||
                old.done !== now.done ||
                old.type_id !== now.type_id) {
                recalculate.push(id);
            }
            else if (!linked.has(id)) {
                continue;
            }
            else if (old.amount !== now.amount) {
                recalculate.push(id);
            }
            else if (String(old.date) !== String(now.date) ||
                old.deleted !== now.deleted) {
                follow.push(id);
            }
        }
        await syncTaskStock(trx, table, actor, recalculate, lines);
        await followTaskStock(trx, table, actor, follow);
        return result;
    });
}
/** Linked bookings per task id. */
export async function listTaskStock(db, companyId, table, ids) {
    const result = new Map();
    if (ids.length === 0)
        return result;
    const column = taskLinkColumns[table];
    const rows = await db
        .selectFrom('charges')
        .select([
        'id',
        sql `${sql.ref(column)}`.as('task_id'),
        'type_id as charge_type_id',
        'kind',
        sql `CAST(amount AS DOUBLE)`.as('amount'),
    ])
        .where(column, 'in', ids)
        .where('user_id', '=', companyId)
        .orderBy('id')
        .execute();
    for (const { task_id, ...charge } of rows) {
        result.set(task_id, [...(result.get(task_id) ?? []), charge]);
    }
    return result;
}
/** Add the linked bookings to task rows as `charges`. */
export async function withTaskStock(db, companyId, table, rows) {
    const stock = await listTaskStock(db, companyId, table, rows.map((row) => row.id));
    return rows.map((row) => ({ ...row, charges: stock.get(row.id) ?? [] }));
}
/**
 * Stored amount of the tasks for tool results. One task row is one hive, so
 * `amountPerHive` is `null` when the rows have different amounts.
 */
export async function summarizeTaskAmounts(db, companyId, table, ids) {
    if (ids.length === 0) {
        return { amountPerHive: null, totalAmount: 0, unit: null };
    }
    const { rows } = await sql `
    SELECT CAST(task.amount AS DOUBLE) AS amount, task_type.unit AS unit
    FROM ${sql.table(table)} AS task
    LEFT JOIN ${sql.table(taskTypeTables[table])} AS task_type
      ON task_type.id = task.type_id
    WHERE task.id IN (${sql.join(ids)}) AND task.user_id = ${companyId}
  `.execute(db);
    const amounts = new Set(rows.map((row) => row.amount ?? 0));
    const units = new Set(rows.map((row) => row.unit || null));
    return {
        amountPerHive: amounts.size === 1 ? [...amounts][0] : null,
        totalAmount: Math.round(rows.reduce((sum, row) => sum + (row.amount ?? 0), 0) * 100) /
            100,
        unit: units.size === 1 ? [...units][0] : null,
    };
}
/** Booked stock of the tasks, summed per charge type and direction. */
export function summarizeTaskStock(db, companyId, table, ids) {
    if (ids.length === 0)
        return Promise.resolve([]);
    return db
        .selectFrom('charges')
        .leftJoin('charge_types', 'charge_types.id', 'charges.type_id')
        .select([
        'charges.type_id as charge_type_id',
        'charge_types.name',
        'charge_types.unit',
        'charges.kind',
        sql `CAST(SUM(charges.amount) AS DOUBLE)`.as('amount'),
        sql `COUNT(charges.id)`.as('rows'),
    ])
        .where(`charges.${taskLinkColumns[table]}`, 'in', ids)
        .where('charges.user_id', '=', companyId)
        .where('charges.deleted', '=', false)
        .groupBy([
        'charges.type_id',
        'charge_types.name',
        'charge_types.unit',
        'charges.kind',
    ])
        .execute();
}
export function listRecipeLines(db, companyId, table, typeId) {
    const column = recipeTypeColumns[table];
    let query = db
        .selectFrom('task_type_stock_lines')
        .select([
        'id',
        sql `${sql.ref(column)}`.as('type_id'),
        'charge_type_id',
        sql `kind`.as('kind'),
        sql `mode`.as('mode'),
        sql `CAST(factor AS DOUBLE)`.as('factor'),
    ])
        .where('user_id', '=', companyId)
        .where(column, 'is not', null);
    if (typeId !== undefined)
        query = query.where(column, '=', typeId);
    return query.orderBy('id').execute();
}
export function replaceRecipeLines(db, companyId, table, typeId, body) {
    return db.transaction().execute(async (trx) => {
        const type = await trx
            .selectFrom(table)
            .select('id')
            .where('id', '=', typeId)
            .where('user_id', '=', companyId)
            .executeTakeFirst();
        if (!type)
            throw httpErrors.NotFound();
        if (table === 'checkup_types' &&
            body.lines.some((line) => line.mode !== 'per_hive')) {
            throw httpErrors.BadRequest('Checkup types have no amount; use mode per_hive');
        }
        if (table !== 'checkup_types' &&
            body.lines.some((line) => line.mode !== 'per_amount')) {
            throw httpErrors.BadRequest('Feed, treatment and harvest types have an amount; use mode per_amount');
        }
        for (const chargeTypeId of new Set(body.lines.map((line) => line.charge_type_id)))
            await requireChargeTypeOwnership(trx, chargeTypeId, companyId);
        await trx
            .deleteFrom('task_type_stock_lines')
            .where(recipeTypeColumns[table], '=', typeId)
            .where('user_id', '=', companyId)
            .execute();
        if (body.lines.length > 0) {
            await trx
                .insertInto('task_type_stock_lines')
                .values(body.lines.map((line) => ({
                ...recipeTypeValues(table, typeId),
                charge_type_id: line.charge_type_id,
                kind: line.kind,
                mode: line.mode,
                factor: line.factor,
                user_id: companyId,
            })))
                .execute();
        }
        return listRecipeLines(trx, companyId, table, typeId);
    });
}
