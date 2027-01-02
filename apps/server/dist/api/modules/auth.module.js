import { randomBytes } from 'node:crypto';
import { UAParser } from 'ua-parser-js';
import { hashPassword } from '../utils/password.util.js';
function buildUserAgent(req) {
    try {
        const agent = UAParser(req.headers['user-agent']);
        const userAgentInsert = [
            agent.os.name,
            agent.browser.name,
            agent.device.vendor,
            agent.device.model,
        ]
            .filter(Boolean)
            .join('');
        if (!userAgentInsert)
            return 'noUserAgent';
        return userAgentInsert.length > 65
            ? userAgentInsert.substring(0, 64)
            : userAgentInsert;
    }
    catch (error) {
        console.error(error);
        return 'noUserAgent';
    }
}
function createHashedPassword(password) {
    return hashPassword(password);
}
async function confirmAccount(db, id) {
    await db
        .updateTable('bees')
        .set({ state: 1, reset: '' })
        .where('id', '=', id)
        .execute();
    const user = await db
        .selectFrom('bees')
        .select('email')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
    return user.email;
}
async function unsubscribeMail(db, id) {
    await db
        .updateTable('bees')
        .set({ newsletter: false })
        .where('id', '=', id)
        .execute();
    const user = await db
        .selectFrom('bees')
        .select('email')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
    return user.email;
}
async function resetMail(db, id) {
    await db
        .updateTable('bees')
        .set({
        reset: randomBytes(64).toString('hex'),
        reset_timestamp: new Date(),
    })
        .where('id', '=', id)
        .execute();
    return db
        .selectFrom('bees')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
}
async function resetPassword(db, id, inputPassword) {
    const { salt, password } = await createHashedPassword(inputPassword);
    await db.transaction().execute(async (trx) => {
        const user = await trx
            .selectFrom('bees')
            .select('state')
            .where('id', '=', id)
            .executeTakeFirstOrThrow();
        // An inactive account has not completed e-mail verification. Do not let
        // a passkey enrolled during sign-up survive recovery and activate it.
        // Active accounts keep their passkeys when adding a password fallback.
        if (user.state === 0) {
            await trx
                .deleteFrom('webauthn_credentials')
                .where('bee_id', '=', id)
                .execute();
        }
        // Password reset also confirms accounts for users missing activation mail.
        await trx
            .updateTable('bees')
            .set({ reset: '', state: 1, password, salt })
            .where('id', '=', id)
            .execute();
    });
    return db
        .selectFrom('bees')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
}
export { buildUserAgent, confirmAccount, createHashedPassword, resetMail, resetPassword, unsubscribeMail, };
