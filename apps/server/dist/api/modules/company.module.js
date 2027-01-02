import { randomBytes } from 'node:crypto';
import httpErrors from 'http-errors';
import { sql } from 'kysely';
import { ROLES } from '../../config/constants.config.js';
import { deleteCompany } from './account_deletion.module.js';
import { autoFill } from './company_defaults.module.js';
import { reviewPassword } from './login.module.js';
import { isPremium, premiumPaidDate } from './premium.module.js';
const PROMO_COOLDOWN_HOURS = 48;
export async function findCompanyByApiKey(db, apiKey) {
    const company = await db
        .selectFrom('companies')
        .selectAll()
        .where('api_key', '=', apiKey)
        .where('api_active', '=', true)
        .executeTakeFirst();
    if (!company)
        throw httpErrors.NotFound();
    return company;
}
export async function redeemCompanyCoupon(db, companyId, body) {
    const paid = await db.transaction().execute(async (transaction) => {
        const company = await transaction
            .selectFrom('companies')
            .select('id')
            .where('id', '=', companyId)
            .forUpdate()
            .executeTakeFirst();
        if (!company)
            throw httpErrors.NotFound('Company not found');
        const cooldownStarted = new Date(Date.now() - PROMO_COOLDOWN_HOURS * 60 * 60 * 1000);
        const recentPromo = await transaction
            .selectFrom('promos')
            .select('id')
            .where('user_id', '=', companyId)
            .where('used', '=', true)
            .where('date', '>', cooldownStarted)
            .executeTakeFirst();
        if (recentPromo)
            throw httpErrors.TooManyRequests('promoCooldown');
        const promo = await transaction
            .selectFrom('promos')
            .select(['id', 'months'])
            .where('code', '=', body.coupon)
            .where('used', '=', false)
            .forUpdate()
            .executeTakeFirst();
        if (!promo)
            throw httpErrors.NotFound();
        const months = promo.months ?? 12;
        await transaction
            .updateTable('companies')
            .set({ paid: premiumPaidDate(months) })
            .where('id', '=', companyId)
            .executeTakeFirst();
        await transaction
            .insertInto('payments')
            .values({
            date: new Date(),
            user_id: companyId,
            months,
            amount: 0,
            type: 'promo',
        })
            .executeTakeFirst();
        await transaction
            .updateTable('promos')
            .set({ used: true, date: new Date(), user_id: companyId })
            .where('id', '=', promo.id)
            .executeTakeFirst();
        return transaction
            .selectFrom('companies')
            .select('paid')
            .where('id', '=', companyId)
            .executeTakeFirstOrThrow();
    });
    return paid;
}
export async function getCompanyApiKey(db, companyId) {
    if (!(await isPremium(companyId, db)))
        throw httpErrors.PaymentRequired();
    const result = await db
        .selectFrom('companies')
        .select('api_key')
        .where('id', '=', companyId)
        .executeTakeFirst();
    return { ...result };
}
export function listCompanyCounts(db, companyId) {
    return db
        .selectFrom('counts')
        .selectAll()
        .where('user_id', '=', companyId)
        .execute();
}
export async function createCompany(db, beeId, body) {
    return db.transaction().execute(async (transaction) => {
        const existing = await transaction
            .selectFrom('companies')
            .innerJoin('company_bee', 'company_bee.user_id', 'companies.id')
            .select('companies.id')
            .where('companies.name', '=', body.name)
            .where('company_bee.bee_id', '=', beeId)
            .executeTakeFirst();
        if (existing)
            throw httpErrors.Conflict('Company name already exists');
        const companyInsert = await transaction
            .insertInto('companies')
            .values({ name: body.name })
            .executeTakeFirstOrThrow();
        const companyId = Number(companyInsert.insertId);
        const user = await transaction
            .selectFrom('bees')
            .select('lang')
            .where('id', '=', beeId)
            .executeTakeFirstOrThrow();
        await transaction
            .insertInto('company_bee')
            .values({ bee_id: beeId, user_id: companyId })
            .execute();
        await autoFill(transaction, companyId, user.lang ?? 'en');
        return transaction
            .selectFrom('companies')
            .selectAll()
            .where('id', '=', companyId)
            .executeTakeFirstOrThrow();
    });
}
export async function updateCompany(db, beeId, companyId, body) {
    if (body.password !== undefined) {
        await reviewPassword(db, beeId, body.password);
    }
    return db.transaction().execute(async (transaction) => {
        const company = await transaction
            .selectFrom('companies')
            .selectAll()
            .where('id', '=', companyId)
            .executeTakeFirst();
        if (!company)
            throw httpErrors.NotFound('Company not found');
        if ((body.api_change === true || body.api_active === true) &&
            !(await isPremium(companyId, transaction))) {
            throw httpErrors.PaymentRequired();
        }
        const apiActive = body.api_active ?? company.api_active;
        const regenerateKey = body.api_change === true || (apiActive && !company.api_key);
        await transaction
            .updateTable('companies')
            .set({
            ...(body.name !== undefined && { name: body.name }),
            ...(body.api_active !== undefined && {
                api_active: body.api_active,
            }),
            ...(regenerateKey && { api_key: randomBytes(25).toString('hex') }),
            ...(body.breeding_system !== undefined && {
                breeding_system: body.breeding_system,
            }),
        })
            .where('id', '=', companyId)
            .execute();
        const result = await transaction
            .selectFrom('companies')
            .selectAll()
            .where('id', '=', companyId)
            .executeTakeFirstOrThrow();
        const { api_key: _apiKey, image: _image, ...safeResult } = result;
        return safeResult;
    });
}
export async function deleteOwnedCompany(db, beeId, companyId) {
    const membership = await db
        .selectFrom('company_bee')
        .select(['id', 'rank'])
        .where('bee_id', '=', beeId)
        .where('user_id', '=', companyId)
        .executeTakeFirst();
    if (!membership)
        throw httpErrors.NotFound('Company not found');
    if (membership.rank !== ROLES.admin) {
        throw httpErrors.Forbidden('Only an admin of the company can delete it.');
    }
    const otherUser = await db
        .selectFrom('company_bee')
        .select('bee_id')
        .where('user_id', '=', companyId)
        .where('bee_id', '!=', beeId)
        .executeTakeFirst();
    if (otherUser) {
        throw httpErrors(403, 'Other user(s) found, please remove them first.', {
            code: 'COMPANY_HAS_OTHER_USERS',
        });
    }
    // Fixed order (oldest membership first), so the company that becomes
    // active after the deletion is predictable.
    const otherCompany = await db
        .selectFrom('company_bee')
        .select('user_id')
        .where('bee_id', '=', beeId)
        .where('user_id', '!=', companyId)
        .orderBy('id', 'asc')
        .executeTakeFirst();
    if (!otherCompany?.user_id) {
        throw httpErrors(403, 'This is your last company, you cannot delete it.', {
            code: 'LAST_COMPANY',
        });
    }
    await deleteCompany(db, companyId);
    return otherCompany.user_id;
}
export async function getCompanyPaymentStats(db, companyId) {
    const payments = await db
        .selectFrom('payments')
        .select(['id', 'date', 'amount', 'months'])
        .where('user_id', '=', companyId)
        .orderBy('date', 'desc')
        .execute();
    const [currentYear, lastYear] = await Promise.all([
        db
            .selectFrom('payments')
            .select(sql `COUNT(id)`.as('count'))
            .where(sql `YEAR(date) = YEAR(CURDATE())`)
            .executeTakeFirstOrThrow(),
        db
            .selectFrom('payments')
            .select(sql `COUNT(id)`.as('count'))
            .where(sql `YEAR(date) = YEAR(CURDATE()) - 1`)
            .executeTakeFirstOrThrow(),
    ]);
    return {
        company: {
            count: payments.length,
            months: payments.reduce((total, payment) => total + (payment.months ?? 0), 0),
        },
        countCurrentYear: currentYear.count,
        countLastYear: lastYear.count,
    };
}
