import httpErrors from 'http-errors';
import { sql } from 'kysely';
import { actorProjection } from './actor_projection.module.js';
import { limitApiary } from './premium.module.js';
import { deleteTagLinks, setTagLinks, tagProjection } from './tag.module.js';
const orderColumns = {
    id: 'apiaries.id',
    name: 'apiaries.name',
    modus: 'apiaries.modus',
    'hive_count.count': 'hives_counts.count',
    created_at: 'apiaries.created_at',
    updated_at: 'apiaries.updated_at',
    deleted_at: 'apiaries.deleted_at',
};
function apiarySelections() {
    return [
        'apiaries.id',
        sql `apiaries.name`.as('name'),
        'apiaries.description',
        sql `CAST(apiaries.latitude AS DOUBLE)`.as('latitude'),
        sql `CAST(apiaries.longitude AS DOUBLE)`.as('longitude'),
        'apiaries.elevation',
        'apiaries.note',
        'apiaries.url',
        'apiaries.modus',
        'apiaries.deleted',
        'apiaries.deleted_at',
        'apiaries.user_id',
        'apiaries.bee_id',
        'apiaries.edit_id',
        'apiaries.created_at',
        'apiaries.updated_at',
        tagProjection('apiary', 'apiaries.id'),
    ];
}
function hiveCountProjection() {
    return sql `
    CASE WHEN hives_counts.id IS NOT NULL THEN JSON_OBJECT(
      'id', hives_counts.id,
      'apiary_name', hives_counts.apiary_name,
      'count', hives_counts.count,
      'grouphivescount', hives_counts.grouphivescount
    ) ELSE NULL END
  `.as('hive_count');
}
function selectApiaries(db) {
    return db
        .selectFrom('apiaries')
        .leftJoin('hives_counts', 'hives_counts.id', 'apiaries.id')
        .select([...apiarySelections(), hiveCountProjection()]);
}
function inputValues(input) {
    return {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && {
            description: input.description,
        }),
        ...(input.latitude !== undefined && { latitude: input.latitude }),
        ...(input.longitude !== undefined && { longitude: input.longitude }),
        ...(input.elevation !== undefined && { elevation: input.elevation }),
        ...(input.note !== undefined && { note: input.note }),
        ...(input.url !== undefined && { url: input.url }),
        ...(input.modus !== undefined && { modus: input.modus }),
        ...(input.deleted !== undefined && {
            deleted: input.deleted,
            deleted_at: input.deleted ? new Date() : null,
        }),
        ...(input.deleted_at !== undefined && {
            deleted_at: input.deleted_at === null ? null : new Date(input.deleted_at),
        }),
    };
}
async function hasDuplicateName(db, companyId, name, excludeId) {
    let query = db
        .selectFrom('apiaries')
        .select('id')
        .where('user_id', '=', companyId)
        .where('name', '=', name)
        .where('deleted', '=', false)
        .where('modus', '=', true);
    if (excludeId !== undefined)
        query = query.where('id', '!=', excludeId);
    return Boolean(await query.executeTakeFirst());
}
export async function listApiaries(db, companyId, input, options = {}) {
    let base = db
        .selectFrom('apiaries')
        .leftJoin('hives_counts', 'hives_counts.id', 'apiaries.id')
        .where('apiaries.user_id', '=', companyId)
        .where('apiaries.deleted', '=', input.deleted === true);
    if (input.modus !== undefined && input.modus !== null) {
        base = base.where('apiaries.modus', '=', input.modus);
    }
    const search = input.q === undefined ? '' : String(input.q).trim();
    if (search) {
        base = base.where((expression) => expression.or([
            expression('apiaries.name', 'like', `%${search}%`),
            expression('apiaries.description', 'like', `%${search}%`),
            expression('apiaries.note', 'like', `%${search}%`),
        ]));
    }
    const count = await base
        .select(sql `COUNT(apiaries.id)`.as('count'))
        .executeTakeFirstOrThrow();
    let query = base.select([...apiarySelections(), hiveCountProjection()]);
    // After the count, so the total still counts all matches.
    if (options.afterId !== undefined) {
        query = query.where('apiaries.id', '>', options.afterId);
    }
    if (input.details) {
        query = query
            .leftJoin('bees as creator', 'creator.id', 'apiaries.bee_id')
            .leftJoin('bees as editor', 'editor.id', 'apiaries.edit_id')
            .select([actorProjection('creator'), actorProjection('editor')]);
    }
    if (input.order) {
        const fields = Array.isArray(input.order) ? input.order : [input.order];
        fields.forEach((field, index) => {
            const direction = Array.isArray(input.direction)
                ? input.direction[index]
                : input.direction;
            query = query.orderBy(orderColumns[field], direction?.toLowerCase() === 'desc' ? 'desc' : 'asc');
        });
    }
    const page = input.offset ?? 0;
    const limit = input.limit === 0 || input.limit === undefined ? 10 : input.limit;
    const results = await query
        .orderBy('apiaries.id', 'asc')
        .limit(limit)
        .offset(page * limit)
        .execute();
    return { results, total: Number(count.count) };
}
export async function getApiaryDetail(db, companyId, id) {
    const apiary = await selectApiaries(db)
        .leftJoin('bees as creator', 'creator.id', 'apiaries.bee_id')
        .leftJoin('bees as editor', 'editor.id', 'apiaries.edit_id')
        .select([actorProjection('creator'), actorProjection('editor')])
        .where('apiaries.id', '=', id)
        .where('apiaries.user_id', '=', companyId)
        .where('apiaries.deleted', '=', false)
        .executeTakeFirst();
    if (!apiary)
        throw httpErrors.NotFound();
    const [sameLocation, firstMovedate, hives] = await Promise.all([
        db
            .selectFrom('apiaries')
            .select(['id', sql `name`.as('name')])
            .where('user_id', '=', companyId)
            .where('deleted', '=', false)
            .where('modus', '=', true)
            .orderBy('name', 'asc')
            .execute(),
        db
            .selectFrom('movedates')
            .select([
            'id',
            sql `date`.as('date'),
            'apiary_id',
            'hive_id',
            'bee_id',
            'edit_id',
            'created_at',
            'updated_at',
        ])
            .where('apiary_id', '=', apiary.id)
            .orderBy('date', 'desc')
            .executeTakeFirst(),
        selectApiaryHives(db)
            .where('hives_locations.apiary_id', '=', apiary.id)
            .execute(),
    ]);
    return { ...apiary, firstMovedate, sameLocation, hives };
}
/** Active hives with their current queen and tags, ordered by position and name. */
function selectApiaryHives(db) {
    return db
        .selectFrom('hives_locations')
        .innerJoin('hives', 'hives.id', 'hives_locations.hive_id')
        .leftJoin('queens_locations', 'queens_locations.hive_id', 'hives.id')
        .leftJoin('queens', 'queens.id', 'queens_locations.queen_id')
        .select([
        sql `hives.name`.as('name'),
        'hives.id',
        'hives.position',
        'queens_locations.queen_name',
        'queens_locations.queen_modus',
        'queens.mark_colour',
        tagProjection('hive', 'hives.id'),
    ])
        .where('hives_locations.hive_deleted', '=', false)
        .where('hives_locations.hive_modus', '=', true)
        .orderBy('hives.position', 'asc')
        .orderBy('hives.name', 'asc');
}
/**
 * The active hives and the latest movement of each apiary, with two queries
 * for all apiaries instead of getApiaryDetail per apiary.
 */
export async function listApiaryHives(db, companyId, apiaryIds) {
    if (apiaryIds.length === 0)
        return { hives: [], movedates: [] };
    const [hives, movedates] = await Promise.all([
        selectApiaryHives(db)
            .select('hives_locations.apiary_id')
            .where('hives_locations.user_id', '=', companyId)
            .where('hives_locations.apiary_id', 'in', apiaryIds)
            .execute(),
        db
            .selectFrom((eb) => eb
            .selectFrom('movedates')
            .select([
            'id',
            sql `date`.as('date'),
            'apiary_id',
            'hive_id',
            'bee_id',
            'edit_id',
            'created_at',
            'updated_at',
            sql `ROW_NUMBER() OVER (PARTITION BY apiary_id ORDER BY date DESC, id DESC)`.as('position'),
        ])
            .where('apiary_id', 'in', apiaryIds)
            .as('ranked'))
            .select([
            'id',
            'date',
            'apiary_id',
            'hive_id',
            'bee_id',
            'edit_id',
            'created_at',
            'updated_at',
        ])
            .where('position', '=', 1)
            .execute(),
    ]);
    return { hives, movedates };
}
export async function createApiary(db, companyId, beeId, body) {
    if (await limitApiary(companyId, db)) {
        throw httpErrors.PaymentRequired('Free plan apiary limit reached — premium subscription required to create more apiaries');
    }
    return db.transaction().execute(async (transaction) => {
        if (await hasDuplicateName(transaction, companyId, body.name)) {
            throw httpErrors.Conflict('name');
        }
        const insert = await transaction
            .insertInto('apiaries')
            .values({
            ...inputValues(body),
            latitude: body.latitude ?? 0,
            longitude: body.longitude ?? 0,
            bee_id: beeId,
            user_id: companyId,
        })
            .executeTakeFirstOrThrow();
        const id = Number(insert.insertId);
        await setTagLinks(transaction, companyId, 'apiary', [id], body.tag_ids);
        return transaction
            .selectFrom('apiaries')
            .select(apiarySelections())
            .where('id', '=', id)
            .executeTakeFirstOrThrow();
    });
}
export function updateApiaries(db, companyId, beeId, ids, input) {
    return db.transaction().execute(async (transaction) => {
        if (input.name !== undefined) {
            if (ids.length > 1)
                throw httpErrors.Conflict('name');
            if (await hasDuplicateName(transaction, companyId, input.name, ids[0])) {
                throw httpErrors.Conflict('name');
            }
        }
        const result = await transaction
            .updateTable('apiaries')
            .set({ ...inputValues(input), edit_id: beeId })
            .where('id', 'in', ids)
            .where('user_id', '=', companyId)
            .executeTakeFirst();
        await setTagLinks(transaction, companyId, 'apiary', ids, input.tag_ids);
        return Number(result.numUpdatedRows);
    });
}
export async function updateApiaryStatus(db, companyId, beeId, ids, status) {
    const result = await db
        .updateTable('apiaries')
        .set({ edit_id: beeId, modus: status })
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    return Number(result.numUpdatedRows);
}
export function deleteApiaries(db, companyId, beeId, ids, options) {
    return db.transaction().execute(async (transaction) => {
        const apiaries = await selectApiaries(transaction)
            .where('apiaries.user_id', '=', companyId)
            .where('apiaries.id', 'in', ids)
            .execute();
        const softIds = [];
        const hardIds = [];
        for (const apiary of apiaries) {
            if (apiary.hive_count) {
                throw httpErrors.Forbidden('Apiary still contains hives — move or delete the hives first before deleting the apiary');
            }
            if ((apiary.deleted || options.hard) && !options.restore) {
                hardIds.push(apiary.id);
            }
            else {
                softIds.push(apiary.id);
            }
        }
        if (hardIds.length > 0) {
            await transaction
                .deleteFrom('apiaries')
                .where('user_id', '=', companyId)
                .where('id', 'in', hardIds)
                .execute();
            await deleteTagLinks(transaction, 'apiary', hardIds);
        }
        if (softIds.length > 0) {
            await transaction
                .updateTable('apiaries')
                .set({
                deleted: !options.restore,
                deleted_at: options.restore ? null : new Date(),
                edit_id: beeId,
            })
                .where('user_id', '=', companyId)
                .where('id', 'in', softIds)
                .execute();
        }
        return apiaries;
    });
}
export function getApiariesByIds(db, companyId, ids) {
    return db
        .selectFrom('apiaries')
        .select(apiarySelections())
        .where('user_id', '=', companyId)
        .where('id', 'in', ids)
        .execute();
}
