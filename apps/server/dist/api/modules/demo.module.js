import { randomBytes } from 'node:crypto';
import dayjs from 'dayjs';
import httpErrors from 'http-errors';
import { DEMO_ACCOUNTS, DEMO_REVIEW_ACCOUNT, ROLES, } from '../../config/constants.config.js';
import { hashPassword } from '../utils/password.util.js';
import { deleteCompany } from './account_deletion.module.js';
import { insertRearingMethod, REARING_GRAFT_STEP, } from './company_defaults.module.js';
import { ARCHIVE_VERSION, insertCompanyData, } from './company_transfer.module.js';
import { DEMO_LANGUAGES, generateDemoData } from './demo_data.module.js';
import { saveFieldSettings } from './field_setting.module.js';
import { fetchUser, getPaidRank } from './login.module.js';
const PREMIUM_YEARS = 2;
const SCALE_DATA_CHUNK = 500;
/**
 * Field settings of the viewer and the review account: show all fields that
 * the demo data fills.
 */
const VIEWER_FIELD_SETTINGS = {
    checkup: {
        ratings: {
            brood: true,
            calm_comb: true,
            comb: true,
            pollen: true,
            swarm: true,
            temper: true,
            colony_strength: true,
            spring_development: true,
            max: 4,
        },
        checkboxes: {
            queen: true,
            queencells: true,
            capped_brood: true,
            eggs: true,
        },
        frame: {
            broodframes: true,
            honeyframes: true,
            foundation: true,
            emptyframes: true,
        },
        strength: true,
        weight: false,
        temperature: true,
        varroa: true,
    },
    harvest: { water: true, frames: true },
    treatment: { wait: false, vet: false, temperature: true },
    charge: { price: true, bestbefore: true },
    general: { url: false },
};
/**
 * Returns the ID of the account with the email, and creates the account if
 * it does not exist. The account gets a random password, and no newsletter
 * or reminder mails. Nobody knows the password.
 */
async function demoAccount(trx, email, lang, activated) {
    const existing = await trx
        .selectFrom('bees')
        .select('id')
        .where('email', '=', email)
        .executeTakeFirst();
    const values = { lang, newsletter: false, last_visit: new Date() };
    if (existing) {
        await trx
            .updateTable('bees')
            .set(values)
            .where('id', '=', existing.id)
            .execute();
        return existing.id;
    }
    const insert = await trx
        .insertInto('bees')
        .values({
        ...values,
        ...(await hashPassword(randomBytes(32).toString('hex'))),
        email,
        username: 'Demo',
        state: activated ? 1 : 0,
    })
        .executeTakeFirstOrThrow();
    return Number(insert.insertId);
}
/**
 * Rebuilds the demo company of one language:
 * 1. Creates the owner and the viewer account (`DEMO_ACCOUNTS`), and the
 *    review account (`DEMO_REVIEW_ACCOUNT`) of its language, if they do not
 *    exist. Set the password of the owner and of the review account with
 *    "Forgot password".
 * 2. Inserts a new demo company with generated data for the year of
 *    `today` and the two years before it. The viewer gets rank read-only,
 *    the review account rank user.
 * 3. Deletes the old demo companies, after the new company is complete.
 *
 * A company of the demo accounts with other members is not a demo
 * company: the rebuild removes the demo accounts from it and keeps it.
 */
export async function rebuildDemoCompany(db, language, today = dayjs().format('YYYY-MM-DD')) {
    const accounts = DEMO_ACCOUNTS[language];
    const demo = generateDemoData(language, today);
    const result = await db.transaction().execute(async (trx) => {
        const ownerId = await demoAccount(trx, accounts.owner, language, false);
        const viewerId = await demoAccount(trx, accounts.viewer, language, true);
        const reviewId = language === DEMO_REVIEW_ACCOUNT.language
            ? await demoAccount(trx, DEMO_REVIEW_ACCOUNT.email, language, false)
            : undefined;
        const demoIds = reviewId
            ? [ownerId, viewerId, reviewId]
            : [ownerId, viewerId];
        const memberships = await trx
            .selectFrom('company_bee')
            .select('user_id')
            .where('bee_id', 'in', demoIds)
            .execute();
        const companyIds = [
            ...new Set(memberships.flatMap((row) => (row.user_id ? [row.user_id] : []))),
        ];
        const shared = companyIds.length
            ? (await trx
                .selectFrom('company_bee')
                .select('user_id')
                .distinct()
                .where('user_id', 'in', companyIds)
                .where('bee_id', 'not in', demoIds)
                .execute()).flatMap((row) => (row.user_id ? [row.user_id] : []))
            : [];
        if (shared.length)
            await trx
                .deleteFrom('company_bee')
                .where('bee_id', 'in', demoIds)
                .where('user_id', 'in', shared)
                .execute();
        const { companyId, hives } = await insertCompanyData(trx, ownerId, demo.data, {
            version: ARCHIVE_VERSION,
            name: demo.companyName,
            paid: dayjs(today).add(PREMIUM_YEARS, 'year').toDate(),
        });
        await trx
            .insertInto('company_bee')
            .values([
            { bee_id: viewerId, user_id: companyId, rank: ROLES.read },
            ...(reviewId
                ? [{ bee_id: reviewId, user_id: companyId, rank: ROLES.user }]
                : []),
        ])
            .execute();
        // One rearing method, used by the rearing of each year.
        const method = await insertRearingMethod(trx, companyId, language);
        for (const rearing of demo.rearings)
            await trx
                .insertInto('rearings')
                .values({
                ...rearing,
                date: new Date(rearing.date.replace(' ', 'T')),
                symbol: 'venus',
                type_id: method.typeId,
                detail_id: method.detailIds[REARING_GRAFT_STEP],
                user_id: companyId,
                bee_id: ownerId,
                edit_id: ownerId,
            })
                .execute();
        const scale = await trx
            .insertInto('scales')
            .values({
            name: demo.scale.name,
            hive_id: hives[String(demo.scale.hive_id)],
            user_id: companyId,
        })
            .executeTakeFirstOrThrow();
        const scaleId = Number(scale.insertId);
        for (let index = 0; index < demo.scale.readings.length; index += SCALE_DATA_CHUNK)
            await trx
                .insertInto('scale_data')
                .values(demo.scale.readings
                .slice(index, index + SCALE_DATA_CHUNK)
                .map((reading) => ({
                datetime: new Date(reading.datetime.replace(' ', 'T')),
                weight: reading.weight,
                temp1: reading.temp1,
                humidity: reading.humidity,
                rain: reading.rain,
                scale_id: scaleId,
            })))
                .execute();
        await trx
            .updateTable('bees')
            .set({ saved_company: companyId })
            .where('id', 'in', demoIds)
            .execute();
        return {
            companyId,
            ownerId,
            viewerId,
            reviewId,
            old: companyIds.filter((id) => !shared.includes(id)),
            shared,
        };
    });
    for (const beeId of [result.viewerId, result.reviewId])
        if (beeId)
            await saveFieldSettings(db, beeId, { settings: VIEWER_FIELD_SETTINGS });
    for (const companyId of result.old)
        await deleteCompany(db, companyId);
    return {
        language,
        companyId: result.companyId,
        ownerId: result.ownerId,
        viewerId: result.viewerId,
        reviewId: result.reviewId,
        deletedCompanies: result.old,
        leftCompanies: result.shared,
        rows: {
            ...Object.fromEntries(Object.entries(demo.data)
                .filter(([, rows]) => rows.length)
                .map(([table, rows]) => [table, rows.length])),
            rearings: demo.rearings.length,
            scale_data: demo.scale.readings.length,
        },
    };
}
/** Rebuilds the demo companies of all languages. */
export async function rebuildDemo(db, today) {
    const results = [];
    for (const language of DEMO_LANGUAGES)
        results.push(await rebuildDemoCompany(db, language, today));
    return results;
}
/**
 * Returns the login data of the viewer of the demo company. The demo login
 * checks no password and no failed logins, so that nobody can lock the demo
 * with wrong passwords. It accepts only the read-only rank.
 */
export async function demoLogin(db, language) {
    const user = await fetchUser(db, DEMO_ACCOUNTS[language].viewer);
    const company = user?.company.find((item) => item.id === user.saved_company) ??
        user?.company[0];
    if (!user || user.state !== 1 || !company)
        throw httpErrors.ServiceUnavailable('Demo is not available');
    const { rank, paid } = await getPaidRank(db, user.id, company.id);
    if (rank !== ROLES.read)
        throw httpErrors.ServiceUnavailable('Demo is not available');
    return { bee_id: user.id, user_id: company.id, data: user, paid, rank };
}
