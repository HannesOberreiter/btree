import httpErrors from 'http-errors';
import { sql } from 'kysely';
const entityTables = {
    apiary: 'apiaries',
    hive: 'hives',
    checkup: 'checkups',
    treatment: 'treatments',
    feed: 'feeds',
    queen: 'queens',
};
function tagSelections() {
    return [
        'tags.id',
        'tags.name',
        'tags.color',
        sql `tags.types`.as('types'),
        'tags.modus',
        'tags.user_id',
        'tags.created_at',
        'tags.updated_at',
    ];
}
function tagValues(input) {
    return {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.color !== undefined && { color: input.color }),
        ...(input.types !== undefined && {
            types: JSON.stringify([...new Set(input.types)]),
        }),
        ...(input.modus !== undefined && { modus: input.modus }),
    };
}
async function hasDuplicateName(db, companyId, name, excludeId) {
    let query = db
        .selectFrom('tags')
        .select('id')
        .where('user_id', '=', companyId)
        .where('name', '=', name);
    if (excludeId !== undefined)
        query = query.where('id', '!=', excludeId);
    return Boolean(await query.executeTakeFirst());
}
export function listTags(db, companyId, input) {
    let query = db
        .selectFrom('tags')
        .select(tagSelections())
        .where('tags.user_id', '=', companyId);
    if (input.type) {
        query = query.where(sql `JSON_CONTAINS(tags.types, JSON_QUOTE(${input.type}))`);
    }
    if (input.modus !== undefined && input.modus !== null) {
        query = query.where('tags.modus', '=', input.modus);
    }
    return query.orderBy('tags.name', 'asc').orderBy('tags.id', 'asc').execute();
}
export function getTagsByIds(db, companyId, ids) {
    return db
        .selectFrom('tags')
        .select(tagSelections())
        .where('tags.user_id', '=', companyId)
        .where('tags.id', 'in', ids)
        .orderBy('tags.name', 'asc')
        .execute();
}
export function createTag(db, companyId, input) {
    return db.transaction().execute(async (trx) => {
        if (await hasDuplicateName(trx, companyId, input.name)) {
            throw httpErrors.Conflict('name');
        }
        const inserted = await trx
            .insertInto('tags')
            .values({
            ...tagValues(input),
            name: input.name,
            types: JSON.stringify([...new Set(input.types)]),
            user_id: companyId,
        })
            .executeTakeFirstOrThrow();
        return trx
            .selectFrom('tags')
            .select(tagSelections())
            .where('tags.id', '=', Number(inserted.insertId))
            .executeTakeFirstOrThrow();
    });
}
/**
 * Updates tags. When `types` changes, the links to entity types that the
 * tag no longer applies to are deleted.
 */
export function updateTags(db, companyId, ids, input) {
    return db.transaction().execute(async (trx) => {
        if (input.name !== undefined) {
            if (ids.length > 1)
                throw httpErrors.Conflict('name');
            if (await hasDuplicateName(trx, companyId, input.name, ids[0])) {
                throw httpErrors.Conflict('name');
            }
        }
        const result = await trx
            .updateTable('tags')
            .set(tagValues(input))
            .where('id', 'in', ids)
            .where('user_id', '=', companyId)
            .executeTakeFirst();
        if (input.types !== undefined) {
            await trx
                .deleteFrom('tag_links')
                .where('tag_id', 'in', trx
                .selectFrom('tags')
                .select('id')
                .where('id', 'in', ids)
                .where('user_id', '=', companyId))
                .where('entity_type', 'not in', input.types)
                .execute();
        }
        return Number(result.numUpdatedRows);
    });
}
export async function updateTagStatus(db, companyId, ids, status) {
    const result = await db
        .updateTable('tags')
        .set({ modus: status })
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    return Number(result.numUpdatedRows);
}
/** Deletes tags; the foreign key deletes their links. */
export async function deleteTags(db, companyId, ids) {
    const result = await db
        .deleteFrom('tags')
        .where('id', 'in', ids)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    return Number(result.numDeletedRows);
}
/**
 * Replaces the tags of entities with `tagIds`. Does nothing when `tagIds`
 * is undefined. Only entities of the company get links. Each tag must
 * belong to the company and apply to the entity type, else the function
 * throws 400 Bad Request.
 */
export async function setTagLinks(db, companyId, entityType, entityIds, tagIds) {
    if (tagIds === undefined || entityIds.length === 0)
        return;
    const uniqueTagIds = [...new Set(tagIds)];
    if (uniqueTagIds.length > 0) {
        const tags = await db
            .selectFrom('tags')
            .select(['id', sql `types`.as('types')])
            .where('user_id', '=', companyId)
            .where('id', 'in', uniqueTagIds)
            .execute();
        if (tags.length !== uniqueTagIds.length) {
            throw httpErrors.BadRequest('Tag not found');
        }
        for (const tag of tags) {
            if (!tag.types.includes(entityType)) {
                throw httpErrors.BadRequest(`Tag ${tag.id} does not apply to ${entityType}`);
            }
        }
    }
    const table = entityTables[entityType];
    const owned = await db
        .selectFrom(table)
        .select('id')
        .where('user_id', '=', companyId)
        .where('id', 'in', [...new Set(entityIds)])
        .execute();
    const ownedIds = owned.map((row) => row.id);
    if (ownedIds.length === 0)
        return;
    await deleteTagLinks(db, entityType, ownedIds);
    if (uniqueTagIds.length === 0)
        return;
    await db
        .insertInto('tag_links')
        .values(ownedIds.flatMap((entityId) => uniqueTagIds.map((tagId) => ({
        tag_id: tagId,
        entity_type: entityType,
        entity_id: entityId,
    }))))
        .execute();
}
/** Deletes all tag links of entities, for example after a hard delete. */
export async function deleteTagLinks(db, entityType, entityIds) {
    if (entityIds.length === 0)
        return;
    await db
        .deleteFrom('tag_links')
        .where('entity_type', '=', entityType)
        .where('entity_id', 'in', entityIds)
        .execute();
}
/**
 * Selects the tags of an entity row as `tags`, a JSON array of
 * { id, name, color } in name order. `idColumn` is the id column of the
 * entity in the outer query, for example `hives.id`.
 */
export function tagProjection(entityType, idColumn) {
    return sql `(
    SELECT COALESCE(
      JSON_ARRAYAGG(
        JSON_OBJECT('id', tags.id, 'name', tags.name, 'color', tags.color)
        ORDER BY tags.name
      ),
      JSON_ARRAY()
    )
    FROM tag_links
    INNER JOIN tags ON tags.id = tag_links.tag_id
    WHERE tag_links.entity_type = ${entityType}
      AND tag_links.entity_id = ${sql.ref(idColumn)}
  )`.as('tags');
}
/** True when the entity row of `idColumn` has the tag `tagId`. */
export function hasTagCondition(entityType, idColumn, tagId) {
    return sql `EXISTS (
    SELECT 1 FROM tag_links
    WHERE tag_links.entity_type = ${entityType}
      AND tag_links.entity_id = ${sql.ref(idColumn)}
      AND tag_links.tag_id = ${tagId}
  )`;
}
