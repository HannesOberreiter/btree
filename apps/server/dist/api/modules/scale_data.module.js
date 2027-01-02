import dayjs from 'dayjs';
import httpErrors from 'http-errors';
import { sql } from 'kysely';
import { isPaidDayValid, parseDbDateTime } from '../utils/date.util.js';
import { requireScaleOwnership } from './ownership.module.js';
const orderColumns = {
    id: 'scale_data.id',
    'scale.name': 'scales.name',
    'scale.dev_eui': 'scales.dev_eui',
    'scale.hive.name': 'hives.name',
    datetime: 'scale_data.datetime',
    weight: 'scale_data.weight',
    temp1: 'scale_data.temp1',
    temp2: 'scale_data.temp2',
    humidity: 'scale_data.humidity',
    humidity2: 'scale_data.humidity2',
    rain: 'scale_data.rain',
    note: 'scale_data.note',
};
function parseFilters(value) {
    if (!value)
        return [];
    try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed))
            return [];
        return parsed.flatMap((filter) => {
            if (!filter || typeof filter !== 'object')
                return [];
            const candidate = filter;
            const date = candidate.date;
            if (date && typeof date === 'object') {
                const range = date;
                if (typeof range.from === 'string' && typeof range.to === 'string') {
                    return [{ date: { from: range.from, to: range.to } }];
                }
            }
            if (typeof candidate.scale_id === 'number')
                return [{ scale_id: candidate.scale_id }];
            if (typeof candidate.weight === 'number')
                return [{ weight: candidate.weight }];
            if (typeof candidate.temp1 === 'number')
                return [{ temp1: candidate.temp1 }];
            if (typeof candidate.temp2 === 'number')
                return [{ temp2: candidate.temp2 }];
            if (typeof candidate.humidity === 'number')
                return [{ humidity: candidate.humidity }];
            if (typeof candidate.humidity2 === 'number')
                return [{ humidity2: candidate.humidity2 }];
            if (typeof candidate.rain === 'number')
                return [{ rain: candidate.rain }];
            if (typeof candidate.note === 'string')
                return [{ note: candidate.note }];
            return [];
        });
    }
    catch {
        return [];
    }
}
function scaleProjection() {
    return sql `
    JSON_OBJECT(
      'id', scales.id,
      'name', scales.name,
      'dev_eui', scales.dev_eui,
      'hive_id', scales.hive_id,
      'user_id', scales.user_id,
      'hive', CASE WHEN hives.id IS NOT NULL THEN JSON_OBJECT(
        'id', hives.id,
        'name', hives.name,
        'grouphive', hives.grouphive,
        'position', hives.position,
        'note', hives.note,
        'modus', IF(hives.modus = 1, TRUE, FALSE),
        'modus_date', hives.modus_date,
        'deleted', IF(hives.deleted = 1, TRUE, FALSE),
        'deleted_at', hives.deleted_at,
        'created_at', hives.created_at,
        'updated_at', hives.updated_at,
        'user_id', hives.user_id,
        'bee_id', hives.bee_id,
        'edit_id', hives.edit_id,
        'type_id', hives.type_id,
        'source_id', hives.source_id
      ) ELSE NULL END
    )
  `.as('scale');
}
function buildScaleDataQuery(db, companyId, input) {
    let query = db
        .selectFrom('scale_data')
        .innerJoin('scales', 'scales.id', 'scale_data.scale_id')
        .leftJoin('hives', 'hives.id', 'scales.hive_id')
        .where('scales.user_id', '=', companyId)
        .$if(input.ids !== undefined, (qb) => qb.where('scale_data.id', 'in', input.ids ?? []));
    const search = input.q === undefined ? '' : String(input.q).trim();
    if (search) {
        query = query.where((eb) => eb.or([
            eb('scales.name', 'like', `%${search}%`),
            eb('scales.dev_eui', 'like', `%${search}%`),
        ]));
    }
    for (const filter of parseFilters(input.filters)) {
        if ('date' in filter) {
            query = query
                .where('scale_data.datetime', '>=', new Date(filter.date.from))
                .where('scale_data.datetime', '<=', new Date(filter.date.to));
        }
        else if ('scale_id' in filter) {
            query = query.where('scale_data.scale_id', '=', filter.scale_id);
        }
        else if ('weight' in filter) {
            query = query.where('scale_data.weight', '=', String(filter.weight));
        }
        else if ('temp1' in filter) {
            query = query.where('scale_data.temp1', '=', String(filter.temp1));
        }
        else if ('temp2' in filter) {
            query = query.where('scale_data.temp2', '=', String(filter.temp2));
        }
        else if ('humidity' in filter) {
            query = query.where('scale_data.humidity', '=', String(filter.humidity));
        }
        else if ('humidity2' in filter) {
            query = query.where('scale_data.humidity2', '=', String(filter.humidity2));
        }
        else if ('rain' in filter) {
            query = query.where('scale_data.rain', '=', String(filter.rain));
        }
        else if ('note' in filter) {
            query = query.where('scale_data.note', '=', filter.note);
        }
    }
    return query;
}
function selectScaleData(query) {
    return query.select([
        'scale_data.id',
        sql `scale_data.datetime`.as('datetime'),
        'scale_data.weight',
        'scale_data.temp1',
        'scale_data.temp2',
        'scale_data.rain',
        'scale_data.humidity',
        'scale_data.humidity2',
        'scale_data.note',
        'scale_data.scale_id',
        scaleProjection(),
    ]);
}
export async function listScaleData(db, companyId, input) {
    const page = input.offset ?? 0;
    const limit = input.limit === 0 || input.limit === undefined ? 10 : input.limit;
    const base = buildScaleDataQuery(db, companyId, input);
    let query = selectScaleData(base);
    if (input.order) {
        const fields = Array.isArray(input.order) ? input.order : [input.order];
        fields.forEach((field, index) => {
            const direction = Array.isArray(input.direction)
                ? input.direction[index]
                : input.direction;
            query = query.orderBy(orderColumns[field], direction ?? 'asc');
        });
    }
    const [results, count] = await Promise.all([
        query
            .orderBy('scale_data.id', 'asc')
            .limit(limit)
            .offset(page * limit)
            .execute(),
        base.select(sql `COUNT(*)`.as('count')).executeTakeFirst(),
    ]);
    return { results, total: Number(count?.count ?? 0) };
}
export async function createScaleData(db, companyId, body) {
    await requireScaleOwnership(db, body.scale_id, companyId);
    const insert = await db
        .insertInto('scale_data')
        .values({
        datetime: new Date(body.datetime),
        weight: body.weight ?? null,
        temp1: body.temp1 ?? null,
        temp2: body.temp2 ?? null,
        rain: body.rain ?? null,
        humidity: body.humidity ?? null,
        humidity2: body.humidity2 ?? null,
        note: body.note ?? null,
        scale_id: body.scale_id,
    })
        .executeTakeFirstOrThrow();
    return db
        .selectFrom('scale_data')
        .select([
        'id',
        sql `datetime`.as('datetime'),
        'weight',
        'temp1',
        'temp2',
        'rain',
        'humidity',
        'humidity2',
        'note',
        'scale_id',
    ])
        .where('id', '=', Number(insert.insertId))
        .executeTakeFirstOrThrow();
}
export async function updateScaleData(db, companyId, body) {
    if (body.data.scale_id) {
        await requireScaleOwnership(db, body.data.scale_id, companyId);
    }
    const result = await db
        .updateTable('scale_data')
        .set({
        ...(body.data.datetime !== undefined && {
            datetime: new Date(body.data.datetime),
        }),
        ...(body.data.weight !== undefined && { weight: body.data.weight }),
        ...(body.data.temp1 !== undefined && { temp1: body.data.temp1 }),
        ...(body.data.temp2 !== undefined && { temp2: body.data.temp2 }),
        ...(body.data.rain !== undefined && { rain: body.data.rain }),
        ...(body.data.humidity !== undefined && {
            humidity: body.data.humidity,
        }),
        ...(body.data.humidity2 !== undefined && {
            humidity2: body.data.humidity2,
        }),
        ...(body.data.note !== undefined && { note: body.data.note }),
        ...(body.data.scale_id !== undefined && {
            scale_id: body.data.scale_id,
        }),
    })
        .where('id', 'in', body.ids)
        .where('scale_id', 'in', (qb) => qb.selectFrom('scales').select('id').where('user_id', '=', companyId))
        .executeTakeFirst();
    return Number(result.numUpdatedRows);
}
export function getScaleDataByIds(db, companyId, body) {
    return selectScaleData(buildScaleDataQuery(db, companyId, { ids: body.ids })).execute();
}
export async function deleteScaleData(db, companyId, body) {
    const result = await db
        .deleteFrom('scale_data')
        .where('id', 'in', body.ids)
        .where('scale_id', 'in', (qb) => qb.selectFrom('scales').select('id').where('user_id', '=', companyId))
        .executeTakeFirst();
    return Number(result.numDeletedRows);
}
/** Largest weight change in kg between two readings without a warning. */
const WEIGHT_WARNING_LIMIT = 5;
/**
 * Gives the previous weight when the new reading needs a warning, else
 * undefined.
 *
 * - A reading with a weight is compared with the latest reading that has a
 *   weight, so readings without a weight between them do not hide a change.
 * - A reading without a weight gets a warning only when the latest reading
 *   has a weight, so a failed sensor gives one warning and not one for each
 *   reading. Readings from before 2026-11 hold 0 for a missing weight, so a
 *   latest weight of 0 gives no warning.
 */
async function weightToWarnAbout(db, scaleId, latestWeight, newWeight) {
    if (newWeight === undefined) {
        const latest = Number(latestWeight ?? 0);
        return latest !== 0 ? latest : undefined;
    }
    let previous = latestWeight;
    if (previous === null) {
        const row = await db
            .selectFrom('scale_data')
            .select('weight')
            .where('scale_id', '=', scaleId)
            .where('weight', 'is not', null)
            .orderBy('datetime', 'desc')
            .executeTakeFirst();
        previous = row?.weight;
    }
    if (previous === null || previous === undefined)
        return undefined;
    return Math.abs(Number(previous) - newWeight) > WEIGHT_WARNING_LIMIT
        ? Number(previous)
        : undefined;
}
export async function ingestScaleReading(db, target, input) {
    const company = await db
        .selectFrom('companies')
        .select(['id', 'paid'])
        .where('api_key', '=', target.api)
        .where('api_active', '=', true)
        .executeTakeFirst();
    if (!company)
        throw httpErrors.NotFound('Company not found');
    if (!isPaidDayValid(company.paid)) {
        throw httpErrors.PaymentRequired();
    }
    const scaleQuery = db
        .selectFrom('scales')
        .select(['id', 'name'])
        .where('user_id', '=', company.id);
    const scale = await ('ident' in target
        ? scaleQuery.where('name', '=', target.ident)
        : scaleQuery.where('dev_eui', '=', target.devEui)).executeTakeFirst();
    if (!scale)
        throw httpErrors.NotFound('Scale not found');
    const insertDate = input.datetime ? new Date(input.datetime) : new Date();
    const last = await db
        .selectFrom('scale_data')
        .select(['datetime', 'weight'])
        .where('scale_id', '=', scale.id)
        .orderBy('datetime', 'desc')
        .executeTakeFirst();
    if (last?.datetime &&
        input.action === 'CREATE' &&
        dayjs(parseDbDateTime(last.datetime)).isAfter(dayjs(insertDate).subtract(1, 'hour'))) {
        throw httpErrors.TooManyRequests();
    }
    let warning;
    if (input.action === 'CREATE') {
        const previousWeight = await weightToWarnAbout(db, scale.id, last?.weight, input.weight);
        if (previousWeight !== undefined) {
            const recipients = await db
                .selectFrom('company_bee')
                .innerJoin('bees', 'bees.id', 'company_bee.bee_id')
                .select(['bees.email', 'bees.username', 'bees.lang'])
                .where('company_bee.rank', '=', 1)
                .where('company_bee.user_id', '=', company.id)
                .execute();
            warning = {
                scaleName: scale.name,
                previousWeight,
                currentWeight: input.weight ?? null,
                recipients,
            };
        }
    }
    const values = {
        datetime: insertDate,
        weight: input.weight ?? null,
        temp1: input.temp1 ?? null,
        temp2: input.temp2 ?? null,
        rain: input.rain ?? null,
        humidity: input.hum ?? null,
        humidity2: input.hum2 ?? null,
        note: input.note ?? '',
        scale_id: scale.id,
    };
    if (input.action === 'CREATE_DEMO') {
        return { result: values, warning };
    }
    const inserted = await db
        .insertInto('scale_data')
        .values(values)
        .executeTakeFirstOrThrow();
    return {
        result: { id: Number(inserted.insertId), ...values },
        warning,
    };
}
/**
 * Maps the BEEP keys of a TTN payload formatter to a scale reading. The
 * index pairs temperature and humidity of the same sensor. A key without a
 * number, for example null from a failed sensor, gives no value. Gives null
 * when the payload has no known key.
 */
export function readingFromTtnUplink(body) {
    const payload = body.uplink_message.decoded_payload ?? {};
    const keys = {
        weight: 'weight_kg',
        temp1: 't',
        hum: 'h',
        temp2: 't_i',
        hum2: 'h_i',
    };
    if (!Object.values(keys).some((key) => key in payload))
        return null;
    const value = (key) => {
        const raw = payload[key];
        return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
    };
    return {
        action: 'CREATE',
        datetime: body.uplink_message.received_at,
        weight: value(keys.weight),
        temp1: value(keys.temp1),
        hum: value(keys.hum),
        temp2: value(keys.temp2),
        hum2: value(keys.hum2),
    };
}
