import { sql } from 'kysely';
const OBSERVATION_INSERT_BATCH_SIZE = 500;
const OBSERVATION_ID_FILTER_BATCH_SIZE = 1000;
export function mapPublicTaxa(taxa) {
    return taxa === 'velutina' ? 'Vespa velutina' : 'Aethina tumida';
}
export async function insertObservations(db, observations) {
    if (observations.length === 0)
        return;
    for (let offset = 0; offset < observations.length; offset += OBSERVATION_INSERT_BATCH_SIZE) {
        const batch = observations.slice(offset, offset + OBSERVATION_INSERT_BATCH_SIZE);
        await db
            .insertInto('observations')
            .values(batch.map((observation) => ({
            external_id: observation.external_id ?? null,
            external_uuid: observation.external_uuid ?? null,
            external_service: observation.external_service,
            observed_at: new Date(observation.observed_at),
            location: sql `PointFromText(${`POINT(${observation.location.lat} ${observation.location.lng})`})`,
            taxa: observation.taxa,
            data: JSON.stringify(observation.data ?? null),
        })))
            .execute();
    }
}
export async function filterNewObservationExternalIds(db, externalIds, externalService) {
    if (externalIds.length === 0)
        return new Set();
    const existingIds = new Set();
    for (let offset = 0; offset < externalIds.length; offset += OBSERVATION_ID_FILTER_BATCH_SIZE) {
        const batch = externalIds.slice(offset, offset + OBSERVATION_ID_FILTER_BATCH_SIZE);
        const existing = await db
            .selectFrom('observations')
            .select('external_id')
            .where('external_service', '=', externalService)
            .where('external_id', 'in', batch)
            .execute();
        for (const row of existing)
            existingIds.add(row.external_id);
    }
    return new Set(externalIds.filter((id) => !existingIds.has(id)));
}
export async function filterNewObservationExternalUuids(db, uuids, externalService) {
    if (uuids.length === 0)
        return new Set();
    const existing = await db
        .selectFrom('observations')
        .select('external_uuid')
        .where('external_service', '=', externalService)
        .where('external_uuid', 'in', uuids)
        .execute();
    const existingUuids = new Set(existing.map((row) => row.external_uuid));
    return new Set(uuids.filter((uuid) => !existingUuids.has(uuid)));
}
function selectPublicObservations(db) {
    return db.selectFrom('observations').select([
        sql `location`.as('location'),
        // Preserve the JSON-encoded URL expected by public API consumers.
        // mysql2 otherwise decodes MariaDB JSON expressions into plain strings.
        sql `CAST(JSON_EXTRACT(data, '$.uri') AS CHAR)`.as('uri'),
        sql `DATE_FORMAT(observed_at, '%Y-%m-%dT%H:%i:%sZ')`.as('observed_at'),
        sql `JSON_UNQUOTE(JSON_EXTRACT(data, '$.observationType'))`.as('source_observation_type'),
        sql `JSON_UNQUOTE(JSON_EXTRACT(data, '$.reportType'))`.as('source_report_type'),
    ]);
}
function normalizePublicObservationType(observationType, reportType) {
    if (observationType === 'hornet' ||
        observationType === 'nest' ||
        observationType === 'hornet_and_nest') {
        return observationType;
    }
    const normalized = reportType?.trim().toLowerCase() ?? '';
    const includesHornet = normalized.includes('einzeltier') || normalized.includes('hornisse');
    const includesNest = normalized.includes('nest');
    if (includesHornet && includesNest)
        return 'hornet_and_nest';
    if (includesHornet)
        return 'hornet';
    if (includesNest)
        return 'nest';
    return null;
}
function mapPublicObservationRows(rows) {
    return rows.map((row) => {
        const { source_observation_type: observationType, source_report_type: reportType, ...observation } = row;
        return {
            ...observation,
            observation_type: normalizePublicObservationType(observationType, reportType),
        };
    });
}
export async function listRecentObservations(db, taxa) {
    const end = new Date();
    const start = new Date(end.getTime() - 1000 * 60 * 60 * 24 * 30);
    const rows = await selectPublicObservations(db)
        .where('taxa', '=', taxa)
        .where('observed_at', '>=', start)
        .where('observed_at', '<=', end)
        .execute();
    return mapPublicObservationRows(rows);
}
export async function listObservationsByYear(db, taxa, year) {
    const rows = await selectPublicObservations(db)
        .where('taxa', '=', taxa)
        .where('observed_at', '>=', new Date(`${year}-01-01`))
        .where('observed_at', '<', new Date(`${year + 1}-01-01`))
        .execute();
    return mapPublicObservationRows(rows);
}
export async function countObservationsByTaxa(db, taxa) {
    const result = await db
        .selectFrom('observations')
        .select(sql `COUNT(id)`.as('count'))
        .where('taxa', '=', taxa)
        .executeTakeFirstOrThrow();
    return { count: Number(result.count) };
}
export async function getRandomObservationSample(db, externalService, limit) {
    const countResult = await db
        .selectFrom('observations')
        .select(sql `COUNT(id)`.as('count'))
        .where('external_service', '=', externalService)
        .where('external_id', 'is not', null)
        .executeTakeFirstOrThrow();
    const count = Number(countResult.count);
    if (count === 0)
        return [];
    const randomOffset = Math.max(0, Math.floor(Math.random() * (count - limit)));
    return db
        .selectFrom('observations')
        .selectAll()
        .where('external_service', '=', externalService)
        .where('external_id', 'is not', null)
        .offset(randomOffset)
        .limit(limit)
        .execute();
}
export async function deleteObservationsByIds(db, ids) {
    if (ids.length === 0)
        return;
    await db.deleteFrom('observations').where('id', 'in', ids).execute();
}
export function getObservationExternalIdsSample(db, externalService, offset, limit) {
    return db
        .selectFrom('observations')
        .selectAll()
        .where('external_service', '=', externalService)
        .where('external_id', 'is not', null)
        .offset(offset)
        .limit(limit)
        .execute();
}
