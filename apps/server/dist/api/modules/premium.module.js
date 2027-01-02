import httpErrors from 'http-errors';
import { sql } from 'kysely';
import { basicLimit, totalLimit } from '../../config/environment.config.js';
import { isPaidDayValid } from '../utils/date.util.js';
export async function isPremium(id, db) {
    const company = await db
        .selectFrom('companies')
        .select('paid')
        .where('id', '=', id)
        .executeTakeFirst();
    if (!company)
        throw httpErrors.NotFound('Company not found');
    return isPaidDayValid(company.paid);
}
async function countRows(db, table, companyId, activeOnly) {
    let query = db
        .selectFrom(table)
        .select(sql `COUNT(id)`.as('count'))
        .where('user_id', '=', companyId);
    if (activeOnly && table !== 'scales') {
        query = query.where('deleted', '=', false);
    }
    const result = await query.executeTakeFirstOrThrow();
    return Number(result.count);
}
export async function limitHive(companyId, amount, db) {
    const premium = await isPremium(companyId, db);
    if ((amount > basicLimit.hive && !premium) || amount > totalLimit.hive) {
        return true;
    }
    const count = await countRows(db, 'hives', companyId, true);
    return ((count + amount > basicLimit.hive && !premium) ||
        count + amount > totalLimit.hive);
}
export async function limitApiary(companyId, db) {
    const premium = await isPremium(companyId, db);
    const count = await countRows(db, 'apiaries', companyId, true);
    return ((count + 1 > basicLimit.apiary && !premium) || count + 1 > totalLimit.apiary);
}
export async function limitScale(companyId, db) {
    const premium = await isPremium(companyId, db);
    const count = await countRows(db, 'scales', companyId, false);
    return ((count + 1 > basicLimit.scale && !premium) || count + 1 > totalLimit.scale);
}
export function premiumPaidDate(months) {
    const safeMonths = Math.max(1, Math.floor(months));
    return sql `DATE_ADD(IF(paid IS NULL OR paid < CURDATE(), CURDATE(), paid), INTERVAL ${sql.lit(safeMonths)} MONTH)`;
}
export async function addPremium(db, companyId, months = 12, amount = 0, type, providerId) {
    if (providerId && !type) {
        throw new Error('Payment provider ID requires a payment type');
    }
    return db.transaction().execute(async (trx) => {
        const company = await trx
            .selectFrom('companies')
            .select('paid')
            .where('id', '=', companyId)
            .executeTakeFirst();
        if (!company)
            throw httpErrors.NotFound('Company not found');
        const payment = trx.insertInto('payments').values({
            date: new Date(),
            user_id: companyId,
            months,
            amount: amount || 0,
            type,
            provider_id: providerId,
        });
        const insert = providerId
            ? await payment.ignore().executeTakeFirst()
            : await payment.executeTakeFirst();
        if (providerId && Number(insert.numInsertedOrUpdatedRows) === 0) {
            return { paid: company.paid, applied: false };
        }
        await trx
            .updateTable('companies')
            .set({ paid: premiumPaidDate(months) })
            .where('id', '=', companyId)
            .executeTakeFirst();
        const result = await trx
            .selectFrom('companies')
            .select('paid')
            .where('id', '=', companyId)
            .executeTakeFirstOrThrow();
        return { paid: result.paid, applied: true };
    });
}
