import httpErrors from 'http-errors';
import { breedingSystemSchema } from '../schemas/company.schema.js';
import { toDay } from '../utils/queen_placement.util.js';
const RATINGS = [
    'temper',
    'calm_comb',
    'swarm',
    'colony_strength',
    'spring_development',
];
// Harvest sections of the harvest types (column `breeding_section`).
const SECTIONS = ['early', 'summer', 'late', 'stock'];
// Highest value of the rating scale of the breeding systems (1 to 4).
const RATING_MAX = 4;
function daysBetween(from, to) {
    return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}
function round(value, digits) {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
}
function toNumber(value) {
    if (value === null || value === undefined)
        return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}
function inPeriod(day, from, to) {
    return day !== null && day >= from && day < to;
}
/**
 * Performance test values of the queens for one test year, one row per
 * queen. The export lists the queens born before the test year that were in
 * a hive in the test year. With `birth_year`, only the queens born in that year. A queen born in the year before the test year is
 * in her first test year, an older queen in a later test year.
 *
 * The values do not depend on the breeding system. The client maps them to
 * the file format of the system and checks the queen codes.
 *
 * A checkup or harvest belongs to the queen that was in the hive on its
 * `date`. Only done and not deleted tasks count. Ratings: mean of the values
 * above 0, for swarm the lowest value above 0 (1 is the worst). Harvests:
 * sum per breeding section of the harvest type.
 */
export async function listBreedingExport(db, companyId, input) {
    const company = await db
        .selectFrom('companies')
        .select('breeding_system')
        .where('id', '=', companyId)
        .executeTakeFirst();
    const system = breedingSystemSchema.safeParse(company?.breeding_system);
    if (!system.success)
        throw httpErrors.BadRequest('breeding_system');
    const yearStart = `${input.year}-01-01`;
    const yearEnd = `${input.year + 1}-01-01`;
    const yearDays = daysBetween(yearStart, yearEnd);
    const birthYear = input.birth_year;
    const placementRows = await db
        .selectFrom('queen_placements')
        .innerJoin('queens', 'queens.id', 'queen_placements.queen_id')
        .innerJoin('hives', 'hives.id', 'queen_placements.hive_id')
        .select([
        'queens.id as queen_id',
        'queens.name',
        'queens.date',
        'queen_placements.hive_id',
        'hives.name as hive_name',
        'queen_placements.from_date',
        'queen_placements.to_date',
    ])
        .where('queen_placements.user_id', '=', companyId)
        .where('queens.deleted', '=', false)
        .where('queens.date', '<', new Date(yearStart))
        .$if(birthYear !== undefined, (qb) => qb
        .where('queens.date', '>=', new Date(`${birthYear}-01-01`))
        .where('queens.date', '<', new Date(`${(birthYear ?? 0) + 1}-01-01`)))
        .where('queen_placements.from_date', '<', new Date(yearEnd))
        .where('queen_placements.to_date', '>', new Date(yearStart))
        .orderBy('queens.name')
        .orderBy('queens.id')
        .orderBy('queen_placements.from_date')
        .execute();
    if (placementRows.length === 0)
        return {
            breeding_system: system.data,
            year: input.year,
            results: [],
        };
    const hiveIds = [...new Set(placementRows.map((row) => row.hive_id))];
    const [checkups, harvests, movedates] = await Promise.all([
        db
            .selectFrom('checkups')
            .select(['hive_id', 'date', ...RATINGS])
            .where('user_id', '=', companyId)
            .where('deleted', '=', false)
            .where('done', '=', true)
            .where('hive_id', 'in', hiveIds)
            .where('date', '>=', new Date(yearStart))
            .where('date', '<', new Date(yearEnd))
            .execute(),
        db
            .selectFrom('harvests')
            .leftJoin('harvest_types', 'harvest_types.id', 'harvests.type_id')
            .select([
            'harvests.hive_id',
            'harvests.date',
            'harvests.amount',
            'harvest_types.breeding_section',
        ])
            .where('harvests.user_id', '=', companyId)
            .where('harvests.deleted', '=', false)
            .where('harvests.done', '=', true)
            .where('harvests.hive_id', 'in', hiveIds)
            .where('harvests.date', '>=', new Date(yearStart))
            .where('harvests.date', '<', new Date(yearEnd))
            .execute(),
        db
            .selectFrom('movedates')
            .leftJoin('apiaries', 'apiaries.id', 'movedates.apiary_id')
            .select([
            'movedates.hive_id',
            'movedates.date',
            'movedates.apiary_id',
            'apiaries.name as apiary_name',
        ])
            .where('movedates.hive_id', 'in', hiveIds)
            .where('movedates.date', '<', new Date(yearEnd))
            .orderBy('movedates.date', 'desc')
            .orderBy('movedates.id', 'desc')
            .execute(),
    ]);
    const rows = new Map();
    const sums = new Map();
    for (const placement of placementRows) {
        const birthDay = toDay(placement.date);
        let row = rows.get(placement.queen_id);
        if (!row) {
            row = {
                queen_id: placement.queen_id,
                name: placement.name,
                date: birthDay,
                placements: [],
                days: 0,
                full_year: false,
                checkups: 0,
                above_max: false,
                ratings: {
                    temper: null,
                    calm_comb: null,
                    swarm: null,
                    colony_strength: null,
                    spring_development: null,
                },
                harvest: {
                    early: null,
                    summer: null,
                    late: null,
                    stock: null,
                    total: null,
                    unmapped: null,
                },
            };
            rows.set(placement.queen_id, row);
            sums.set(placement.queen_id, {
                ratings: {
                    temper: [],
                    calm_comb: [],
                    swarm: [],
                    colony_strength: [],
                    spring_development: [],
                },
                harvest: { early: [], summer: [], late: [], stock: [], unmapped: [] },
            });
        }
        const values = sums.get(placement.queen_id);
        const placementFrom = toDay(placement.from_date) ?? yearStart;
        const placementTo = toDay(placement.to_date) ?? yearEnd;
        const from = placementFrom > yearStart ? placementFrom : yearStart;
        const to = placementTo < yearEnd ? placementTo : yearEnd;
        const location = movedates.find((move) => move.hive_id === placement.hive_id && (toDay(move.date) ?? '') <= from);
        row.placements.push({
            hive_id: placement.hive_id,
            hive_name: placement.hive_name,
            apiary_id: location?.apiary_id ?? null,
            apiary_name: location?.apiary_name ?? null,
            from_date: from,
            to_date: to,
        });
        row.days += daysBetween(from, to);
        for (const checkup of checkups) {
            if (checkup.hive_id !== placement.hive_id)
                continue;
            if (!inPeriod(toDay(checkup.date), from, to))
                continue;
            row.checkups += 1;
            for (const rating of RATINGS) {
                const value = toNumber(checkup[rating]);
                if (value === null || value <= 0)
                    continue;
                values.ratings[rating].push(value);
                if (value > RATING_MAX)
                    row.above_max = true;
            }
        }
        for (const harvest of harvests) {
            if (harvest.hive_id !== placement.hive_id)
                continue;
            if (!inPeriod(toDay(harvest.date), from, to))
                continue;
            const amount = toNumber(harvest.amount);
            if (amount === null)
                continue;
            const section = SECTIONS.find((name) => name === harvest.breeding_section);
            values.harvest[section ?? 'unmapped'].push(amount);
        }
    }
    const sum = (list) => list.length === 0 ? null : list.reduce((total, value) => total + value, 0);
    for (const [queenId, row] of rows) {
        const values = sums.get(queenId);
        row.full_year = row.days >= yearDays;
        for (const rating of RATINGS) {
            const list = values.ratings[rating];
            if (list.length === 0)
                continue;
            row.ratings[rating] =
                rating === 'swarm'
                    ? Math.min(...list)
                    : round(sum(list) / list.length, 2);
        }
        for (const section of [...SECTIONS, 'unmapped']) {
            const total = sum(values.harvest[section]);
            row.harvest[section] = total === null ? null : round(total, 2);
        }
        const sections = SECTIONS.flatMap((section) => values.harvest[section]);
        const total = sum(sections);
        row.harvest.total = total === null ? null : round(total, 2);
    }
    return {
        breeding_system: system.data,
        year: input.year,
        results: [...rows.values()],
    };
}
