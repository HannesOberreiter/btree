import dayjs from 'dayjs';
import { sql } from 'kysely';
import { deleteTagLinks } from './tag.module.js';
import { updateWithTaskStock } from './task_stock.module.js';
/** Tag entity type of a task table; harvests have no tags. */
const taskTagTypes = {
    feeds: 'feed',
    harvests: null,
    treatments: 'treatment',
    checkups: 'checkup',
};
export function parseTaskFilters(value) {
    if (!value)
        return [];
    const result = [];
    try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed))
            return result;
        for (const filter of parsed) {
            if (!filter || typeof filter !== 'object')
                continue;
            const candidate = filter;
            if (candidate.date && typeof candidate.date === 'object') {
                const date = candidate.date;
                if (typeof date.from === 'string' && typeof date.to === 'string') {
                    result.push({
                        field: 'date',
                        from: new Date(date.from),
                        to: new Date(date.to),
                    });
                }
                continue;
            }
            for (const [field, rawValue] of Object.entries(candidate)) {
                if (Array.isArray(rawValue)) {
                    const values = rawValue.map(Number).filter(Number.isFinite);
                    if (values.length > 0)
                        result.push({ field, values });
                    continue;
                }
                const value = Number(rawValue);
                if (Number.isFinite(value))
                    result.push({ field, value });
            }
        }
    }
    catch {
        return result;
    }
    return result;
}
export function taskOrderings(order, direction, columns) {
    if (!order)
        return [];
    const fields = Array.isArray(order) ? order : [order];
    return fields.flatMap((field, index) => {
        const column = columns[field];
        if (!column)
            return [];
        const selectedDirection = Array.isArray(direction)
            ? direction[index]
            : direction;
        return [
            {
                column,
                direction: selectedDirection?.toLowerCase() === 'desc'
                    ? 'desc'
                    : 'asc',
            },
        ];
    });
}
export function taskPagination(limit, offset) {
    const selectedLimit = limit === 0 || limit === undefined || limit === null ? 10 : limit;
    return { limit: selectedLimit, offset: (offset ?? 0) * selectedLimit };
}
/** Selects the rows after the keyset position in the order date, then id. */
export function taskKeysetCondition(dateColumn, idColumn, keyset) {
    const operator = sql.raw(keyset.sort === 'newest' ? '<' : '>');
    const date = sql.ref(dateColumn);
    const id = sql.ref(idColumn);
    return sql `(${date} ${operator} ${keyset.date} OR (${date} = ${keyset.date} AND ${id} ${operator} ${keyset.id}))`;
}
export function hiveProjection() {
    return sql `
    CASE WHEN hives.id IS NOT NULL THEN JSON_OBJECT(
      'id', hives.id,
      'name', hives.name,
      'grouphive', hives.grouphive,
      'position', hives.position,
      'note', hives.note,
      'modus', IF(hives.modus = 1, TRUE, FALSE),
      'modus_date', hives.modus_date,
      'deleted', IF(hives.deleted = 1, TRUE, FALSE),
      'deleted_at', hives.deleted_at,
      'user_id', hives.user_id,
      'bee_id', hives.bee_id,
      'edit_id', hives.edit_id,
      'type_id', hives.type_id,
      'source_id', hives.source_id,
      'created_at', hives.created_at,
      'updated_at', hives.updated_at
    ) ELSE NULL END
  `.as('hive');
}
export function optionProjection(alias, output) {
    return sql `
    CASE WHEN ${sql.ref(`${alias}.id`)} IS NOT NULL THEN JSON_OBJECT(
      'id', ${sql.ref(`${alias}.id`)},
      'name', ${sql.ref(`${alias}.name`)},
      'favorite', IF(${sql.ref(`${alias}.favorite`)} = 1, TRUE, FALSE),
      'modus', IF(${sql.ref(`${alias}.modus`)} = 1, TRUE, FALSE),
      'user_id', ${sql.ref(`${alias}.user_id`)},
      'created_at', ${sql.ref(`${alias}.created_at`)},
      'updated_at', ${sql.ref(`${alias}.updated_at`)}
    ) ELSE NULL END
  `.as(output);
}
export function taskApiaryProjection(alias, idColumn, dateColumn, output) {
    return sql `
    CASE WHEN ${sql.ref(`${alias}.${idColumn}`)} IS NOT NULL THEN JSON_OBJECT(
      'apiary_id', ${sql.ref(`${alias}.apiary_id`)},
      'apiary_name', ${sql.ref(`${alias}.apiary_name`)},
      'user_id', ${sql.ref(`${alias}.user_id`)},
      ${sql.lit(idColumn)}, ${sql.ref(`${alias}.${idColumn}`)},
      ${sql.lit(dateColumn)}, ${sql.ref(`${alias}.${dateColumn}`)}
    ) ELSE NULL END
  `.as(output);
}
export async function ownedHiveIds(db, companyId, hiveIds) {
    const rows = await db
        .selectFrom('hives')
        .select('id')
        .where('id', 'in', hiveIds)
        .where('user_id', '=', companyId)
        .execute();
    return rows.map((row) => row.id);
}
export function taskSchedule(startDate, enddate, interval, repeat) {
    // Old clients can send no date, the task then starts today.
    const date = startDate || dayjs().format('YYYY-MM-DD');
    const normalizedEnd = !enddate || dayjs(enddate).isBefore(dayjs(date)) ? date : enddate;
    return Array.from({ length: repeat + 1 }, (_, index) => ({
        date: new Date(dayjs(date)
            .add(interval * index, 'days')
            .format('YYYY-MM-DD')),
        enddate: new Date(dayjs(normalizedEnd)
            .add(interval * index, 'days')
            .format('YYYY-MM-DD')),
    }));
}
export function updateTaskStatus(db, table, actor, ids, status) {
    return updateWithTaskStock(db, table, actor, ids, undefined, async (transaction) => {
        const result = await transaction
            .updateTable(table)
            .set({ edit_id: actor.beeId, done: status })
            .where('id', 'in', ids)
            .where('user_id', '=', actor.companyId)
            .executeTakeFirst();
        return Number(result.numUpdatedRows);
    });
}
export function updateTaskDates(db, table, actor, ids, start, end) {
    return updateWithTaskStock(db, table, actor, ids, undefined, async (transaction) => {
        const result = await transaction
            .updateTable(table)
            .set({
            edit_id: actor.beeId,
            date: new Date(start),
            enddate: new Date(end),
        })
            .where('id', 'in', ids)
            .where('user_id', '=', actor.companyId)
            .executeTakeFirst();
        return Number(result.numUpdatedRows);
    });
}
export function deleteTasks(db, table, actor, ids, options) {
    return updateWithTaskStock(db, table, actor, ids, undefined, async (transaction) => {
        const rows = await transaction
            .selectFrom(table)
            .select(['id', 'deleted'])
            .where('id', 'in', ids)
            .where('user_id', '=', actor.companyId)
            .execute();
        const softIds = [];
        const hardIds = [];
        for (const row of rows) {
            if ((row.deleted || options.hard) && !options.restore)
                hardIds.push(row.id);
            else
                softIds.push(row.id);
        }
        if (hardIds.length > 0) {
            await transaction
                .deleteFrom(table)
                .where('id', 'in', hardIds)
                .execute();
            const tagType = taskTagTypes[table];
            if (tagType)
                await deleteTagLinks(transaction, tagType, hardIds);
        }
        if (softIds.length > 0) {
            await transaction
                .updateTable(table)
                .set({
                deleted: !options.restore,
                deleted_at: options.restore ? null : new Date(),
                edit_id: actor.beeId,
            })
                .where('id', 'in', softIds)
                .execute();
        }
        return rows;
    });
}
