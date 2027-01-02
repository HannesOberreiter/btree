import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import httpErrors from 'http-errors';
import { MailService } from '../../services/mail.service.js';
import { isPaidDayValid } from '../utils/date.util.js';
import { hashPassword, verifyPassword } from '../utils/password.util.js';
dayjs.extend(utc);
async function insertWrongPasswordTry(db, beeId) {
    await db
        .insertInto('login_attempts')
        .values({ time: new Date(), bee_id: beeId })
        .execute();
}
async function updateLastLogin(db, beeId) {
    await db
        .updateTable('bees')
        .set({ last_visit: new Date() })
        .where('id', '=', beeId)
        .execute();
}
async function fetchUser(db, email, beeId = 0) {
    let query = db
        .selectFrom('bees')
        .select([
        'id',
        'email',
        'saved_company',
        'username',
        'password',
        'salt',
        'state',
        'lang',
        'format',
        'sound',
        'todo',
        'acdate',
        'newsletter',
    ]);
    query =
        beeId === 0
            ? query.where('email', '=', email)
            : query.where('id', '=', beeId);
    const user = await query.executeTakeFirst();
    if (!user)
        return undefined;
    const company = await db
        .selectFrom('company_bee')
        .innerJoin('companies', 'companies.id', 'company_bee.user_id')
        .select([
        'companies.id',
        'companies.name',
        'companies.paid',
        'companies.api_active',
        'companies.breeding_system',
        'company_bee.rank',
    ])
        .where('company_bee.bee_id', '=', user.id)
        .execute();
    const { password, salt, ...safeUser } = user;
    const result = { ...safeUser, company };
    Object.defineProperties(result, {
        password: { value: password, enumerable: false },
        salt: { value: salt, enumerable: false },
    });
    return result;
}
async function checkBruteForce(db, beeId) {
    const validAttempts = dayjs().subtract(2, 'hour').utc().toDate();
    const result = await db
        .selectFrom('login_attempts')
        .select(db.fn.countAll().as('count'))
        .where('bee_id', '=', beeId)
        .where('time', '>', validAttempts)
        .executeTakeFirstOrThrow();
    if (result.count < 10)
        return false;
    const lastNotice = dayjs().subtract(1, 'day').startOf('day').toDate();
    const user = await db
        .selectFrom('bees')
        .select(['id', 'email', 'lang', 'username'])
        .where('id', '=', beeId)
        .where((eb) => eb.or([
        eb('notice_bruteforce', '<', lastNotice),
        eb('notice_bruteforce', 'is', null),
    ]))
        .executeTakeFirst();
    if (user) {
        void MailService.getInstance().sendMail({
            to: user.email,
            lang: user.lang,
            subject: 'acc_locked',
            name: user.username,
        });
        await db
            .updateTable('bees')
            .set({ notice_bruteforce: new Date() })
            .where('id', '=', user.id)
            .execute();
    }
    return true;
}
/**
 * Checks the password and, when it is valid but stored in a legacy format,
 * replaces the stored hash with plain argon2id. The update matches the old
 * hash, so it does not overwrite a password changed in the meantime.
 */
async function checkPassword(db, beeId, inputPassword, dbPassword, salt) {
    const { valid, needsRehash } = await verifyPassword(inputPassword, dbPassword, salt);
    if (valid && needsRehash && dbPassword) {
        const credentials = await hashPassword(inputPassword);
        await db
            .updateTable('bees')
            .set(credentials)
            .where('id', '=', beeId)
            .where('password', '=', dbPassword)
            .execute();
    }
    return valid;
}
async function reviewPassword(db, beeId, password) {
    const user = await db
        .selectFrom('bees')
        .select(['salt', 'password'])
        .where('id', '=', beeId)
        .executeTakeFirst();
    if (!user ||
        !(await checkPassword(db, beeId, password, user.password, user.salt))) {
        throw httpErrors.Forbidden('Wrong password');
    }
    return true;
}
async function loginCheck(db, email, password, beeId) {
    const user = beeId
        ? await fetchUser(db, '', beeId)
        : await fetchUser(db, email);
    if (!user)
        throw httpErrors.Forbidden('No User');
    if (user.state !== 1)
        throw httpErrors.Unauthorized('Inactive account');
    if (await checkBruteForce(db, user.id))
        throw httpErrors.Locked('too many login attempts');
    if (user.company.length < 1)
        throw httpErrors.Unauthorized('no company');
    const company = user.company.some((item) => item.id === user.saved_company)
        ? user.saved_company
        : user.company[0].id;
    if (company === null)
        throw httpErrors.Unauthorized('no company');
    const { rank, paid } = await getPaidRank(db, user.id, company);
    if (!beeId) {
        if (!(await checkPassword(db, user.id, password, user.password, user.salt))) {
            await insertWrongPasswordTry(db, user.id);
            throw httpErrors.Forbidden('Invalid password');
        }
    }
    await updateLastLogin(db, user.id);
    return { bee_id: user.id, user_id: company, data: user, paid, rank };
}
async function getPaidRank(db, beeId, companyId) {
    const relation = await db
        .selectFrom('company_bee')
        .innerJoin('companies', 'companies.id', 'company_bee.user_id')
        .select(['company_bee.rank', 'companies.paid'])
        .where('company_bee.bee_id', '=', beeId)
        .where('company_bee.user_id', '=', companyId)
        .executeTakeFirst();
    if (!relation)
        throw httpErrors.Unauthorized('Invalid Company / Bee Connection');
    return { rank: relation.rank, paid: isPaidDayValid(relation.paid) };
}
export { fetchUser, getPaidRank, loginCheck, reviewPassword };
