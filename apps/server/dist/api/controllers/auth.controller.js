import { randomBytes, randomUUID } from 'node:crypto';
import dayjs from 'dayjs';
import httpErrors from 'http-errors';
import { DEMO_SESSION_MS, DEMO_VIEWER_EMAILS, ENVIRONMENT, } from '../../config/constants.config.js';
import { discourseSecret, env, frontend, serverLocation, } from '../../config/environment.config.js';
import { KyselyServer } from '../../servers/kysely.server.js';
import { DiscourseSSO } from '../../services/discourse.service.js';
import { AppleAuth, GoogleAuth } from '../../services/federated.service.js';
import { MailService } from '../../services/mail.service.js';
import { buildUserAgent, confirmAccount, createHashedPassword, resetMail, resetPassword, unsubscribeMail, } from '../modules/auth.module.js';
import { demoLogin } from '../modules/demo.module.js';
import { loginCheck } from '../modules/login.module.js';
import { createAuthenticationOptions, createPasskeySignUpOptions, consumePasskeySignUpChallenge, verifyPasskeyAuthentication, verifyPasskeyRegistrationCredential, } from '../modules/passkey.module.js';
import { registerAccount } from '../modules/registration.module.js';
import { deleteSessions } from '../modules/session.module.js';
import { appleCallbackGetSchema, appleCallbackSchema, } from '../schemas/auth.schema.js';
import { parseDbDateTime } from '../utils/date.util.js';
/**
 * Starts a new session for the account and returns whether it is a demo
 * session. Every session of a demo viewer account is a demo session, also
 * after a password login (see `demo.hook.ts`), and it has a shorter
 * lifetime.
 */
async function startSession(req, login) {
    const demo = DEMO_VIEWER_EMAILS.includes(login.data.email ?? '');
    // Add bee_id to req as regenerate will call genid which uses bee_id as prefix to store key
    // see app.config.ts session(genId: function);
    req.bee_id = login.bee_id;
    try {
        await req.session.regenerate();
        req.session.login_at = new Date().toISOString();
        req.session.user = {
            bee_id: login.bee_id,
            user_id: login.user_id,
            paid: login.paid,
            rank: login.rank,
            user_agent: buildUserAgent(req),
            last_visit: new Date(),
            uuid: randomUUID(),
            ip: req.ip,
        };
        if (demo) {
            req.session.demo = true;
            req.session.cookie.maxAge = DEMO_SESSION_MS;
        }
        await req.session.save();
    }
    catch (error) {
        req.log.error(error);
        throw httpErrors[500]('Failed to create session');
    }
    return demo;
}
export default class AuthController {
    static async confirmMail(req, _reply) {
        const body = req.body;
        const key = body.confirm;
        const u = await KyselyServer.getInstance()
            .db.selectFrom('bees')
            .select('id')
            .where('reset', '=', key)
            .executeTakeFirst();
        if (!u) {
            return httpErrors.Forbidden('Confirm Key not found');
        }
        const result = await confirmAccount(KyselyServer.getInstance().db, u.id);
        return { email: result };
    }
    static async resetRequest(req, _reply) {
        const body = req.body;
        const email = body.email;
        const u = await KyselyServer.getInstance()
            .db.selectFrom('bees')
            .select('id')
            .where('email', '=', email)
            .executeTakeFirst();
        if (!u) {
            // "Best Practice" don't tell anyone if the user exists
            // return next(badRequest('User not found!'));
            return { email };
        }
        const result = await resetMail(KyselyServer.getInstance().db, u.id);
        const mail = await MailService.getInstance().sendMail({
            to: result.email,
            lang: result.lang,
            subject: 'pw_reset',
            name: result.username,
            key: result.reset,
        });
        if (!mail) {
            throw httpErrors.Unauthorized('mail');
        }
        if (env !== ENVIRONMENT.production) {
            return {
                email: result.email,
                token: result.reset,
                id: result.id,
            };
        }
        return { email: result.email };
    }
    static async unsubscribeRequest(req, _reply) {
        const body = req.body;
        const email = body.email;
        const u = await KyselyServer.getInstance()
            .db.selectFrom('bees')
            .select('id')
            .where('email', '=', email)
            .executeTakeFirst();
        if (!u) {
            // "Best Practice" don't tell anyone if the user exists
            // return next(badRequest('User not found!'));
            return { email };
        }
        const result = await unsubscribeMail(KyselyServer.getInstance().db, u.id);
        return { email: result };
    }
    static async resetPassword(req, _reply) {
        const { key, password } = req.body;
        const u = await KyselyServer.getInstance()
            .db.selectFrom('bees')
            .select(['id', 'reset_timestamp'])
            .where('reset', '=', key)
            .executeTakeFirst();
        if (!u) {
            return httpErrors.NotFound('Reset key not found!');
        }
        if (u.reset_timestamp &&
            dayjs().diff(parseDbDateTime(u.reset_timestamp), 'hour') > 24) {
            return httpErrors.Forbidden('Reset key too old!');
        }
        const result = await resetPassword(KyselyServer.getInstance().db, u.id, password);
        // End all sessions, so a stolen session stops working.
        await deleteSessions(u.id);
        await MailService.getInstance().sendMail({
            to: result.email,
            lang: result.lang,
            subject: 'pw_reseted',
            name: result.username,
        });
        return { email: result.email };
    }
    static async register(req, _reply) {
        req.log.debug({ message: 'Register attempt', ip: req.ip, body: req.body });
        const body = req.body;
        const { name: inputCompany, isOAuth = false, password, ...inputUser } = body;
        const inputPassword = isOAuth ? randomBytes(16).toString('hex') : password;
        // create hashed password and salt
        const hash = await createHashedPassword(inputPassword);
        // We use the password reset key for email confirmation
        // if the user did not get it is possible to use "forgot password" in addition
        // which will also activate the user
        const reset = randomBytes(64).toString('hex');
        await registerAccount(KyselyServer.getInstance().db, {
            companyName: inputCompany,
            email: inputUser.email,
            lang: inputUser.lang,
            newsletter: inputUser.newsletter,
            source: inputUser.source,
            password: hash.password,
            salt: hash.salt,
            reset,
            state: isOAuth ? 1 : 0,
        });
        const mail = await MailService.getInstance().sendMail({
            to: inputUser.email,
            lang: inputUser.lang,
            subject: isOAuth ? 'register_oauth' : 'register',
            key: reset,
        });
        if (!mail) {
            throw httpErrors.Unauthorized('mail');
        }
        return { email: inputUser.email, activate: reset };
    }
    static logout(req, reply) {
        req.session.destroy((err) => {
            if (err) {
                throw err;
            }
            reply.status(200).send(true);
            return reply;
        });
    }
    static async passkeySignUpOptions(req, _reply) {
        return createPasskeySignUpOptions(req.body);
    }
    static async passkeySignUp(req, _reply) {
        const { challengeId, response, name } = req.body;
        const pending = await consumePasskeySignUpChallenge(challengeId);
        if (!pending)
            throw httpErrors.Forbidden('invalid passkey');
        const credential = await verifyPasskeyRegistrationCredential(pending.challenge, response);
        const reset = randomBytes(64).toString('hex');
        await registerAccount(KyselyServer.getInstance().db, {
            companyName: pending.input.name,
            email: pending.input.email,
            lang: pending.input.lang,
            newsletter: pending.input.newsletter,
            source: pending.input.source,
            password: null,
            salt: null,
            reset,
            state: 0,
            webauthnUserId: pending.userHandle,
            credential: {
                id: credential.id,
                publicKey: credential.publicKey,
                counter: credential.counter,
                transports: credential.transports,
                name: name || buildUserAgent(req),
            },
        });
        const mail = await MailService.getInstance().sendMail({
            to: pending.input.email,
            lang: pending.input.lang,
            subject: 'register',
            key: reset,
        });
        if (!mail) {
            throw httpErrors.Unauthorized('mail');
        }
        // The activation key is emailed to the account owner. Only expose it
        // outside production for the same E2E convenience as password reset.
        return {
            email: pending.input.email,
            ...(env !== ENVIRONMENT.production && { activate: reset }),
        };
    }
    static async passkeyOptions(_req, _reply) {
        return createAuthenticationOptions();
    }
    static async passkeyVerify(req, _reply) {
        const { challengeId, response } = req.body;
        const db = KyselyServer.getInstance().db;
        const beeId = await verifyPasskeyAuthentication(db, challengeId, response);
        const login = await loginCheck(db, '', '', beeId);
        const demo = await startSession(req, login);
        return { data: { ...login.data, demo } };
    }
    static async login(req, _reply) {
        const { email, password } = req.body;
        const login = await loginCheck(KyselyServer.getInstance().db, email, password, undefined);
        const demo = await startSession(req, login);
        return { data: { ...login.data, demo } };
    }
    static async demo(req, _reply) {
        const { lang } = req.body;
        const login = await demoLogin(KyselyServer.getInstance().db, lang);
        const demo = await startSession(req, login);
        return { data: { ...login.data, demo } };
    }
    static async discourse(req, _reply) {
        if (!discourseSecret)
            throw httpErrors.ServiceUnavailable('Discourse SSO is not configured');
        const sso = new DiscourseSSO(discourseSecret);
        const { payload, sig } = req.query;
        if (payload && sig) {
            if (sso.validate(payload, sig)) {
                const user = await KyselyServer.getInstance()
                    .db.selectFrom('bees')
                    .select(['id', 'username', 'email'])
                    .where('id', '=', req.session.user.bee_id)
                    .executeTakeFirstOrThrow();
                const nonce = sso.getNonce(payload);
                const userparams = {
                    nonce,
                    external_id: user.id,
                    email: user.email,
                    username: user.username ? user.username : `anonymous_${user.id}`,
                    name: user.username ? user.username : `anonymous_${user.id}`,
                    suppress_welcome_message: true,
                    require_activation: false,
                };
                const q = sso.buildLoginString(userparams);
                return { q };
            }
            else {
                throw httpErrors.Forbidden('Invalid Signature');
            }
        }
        else {
            throw httpErrors.Forbidden('Missing Signature');
        }
    }
    /**
     * @description handle google oauth callback, redirect to register page if user does not exist or login otherwise with session cookie
     */
    static async google(req, reply) {
        const google = GoogleAuth.getInstance();
        let result;
        const { code: token } = req.query;
        try {
            result = await google.verify(token);
            if (!result.bee_id) {
                if (!result.name && !result.email) {
                    throw new Error('No name or email');
                }
                return reply.redirect(encodeURI(`${frontend}/visitor/register?name=${result.name}&email=${result.email}&oauth=google&server=${serverLocation}`));
            }
        }
        catch (error) {
            req.log.error({ message: 'Error in google callback', error: error });
            return reply.redirect(`${frontend}/visitor/login?error=oauth&server=${serverLocation}`);
        }
        const login = await loginCheck(KyselyServer.getInstance().db, '', '', result.bee_id);
        await startSession(req, login);
        reply.redirect(`${frontend}/visitor/login?server=${serverLocation}`);
        return reply;
    }
    static async apple(req, reply) {
        const apple = AppleAuth.getInstance();
        let result;
        let body;
        try {
            if (req.method === 'GET') {
                const query = appleCallbackGetSchema.parse(req.query);
                const transformedQuery = {
                    code: query.code,
                    id_token: query.id_token,
                    state: query.state,
                    error: query.error,
                    user: undefined,
                };
                if (query.user && query.user.trim() !== '') {
                    try {
                        const userObj = JSON.parse(decodeURIComponent(query.user));
                        transformedQuery.user = userObj;
                    }
                    catch (parseError) {
                        req.log.warn({
                            message: 'Failed to parse user field from Apple callback',
                            error: parseError,
                        });
                    }
                }
                body = appleCallbackSchema.parse(transformedQuery);
            }
            else {
                body = appleCallbackSchema.parse(req.body);
            }
            if (body.error) {
                req.log.error({ message: 'Apple callback error', error: body.error });
                return reply.redirect(`${frontend}/visitor/login?error=oauth&server=${serverLocation}`);
            }
        }
        catch (error) {
            req.log.error({ message: 'Invalid Apple callback body', error });
            return reply.redirect(`${frontend}/visitor/login?error=oauth&server=${serverLocation}`);
        }
        try {
            result = await apple.verify(body.code);
            if (!result.bee_id) {
                return reply.redirect(encodeURI(`${frontend}/visitor/register?email=${result.email}&oauth=apple` +
                    `&server=${serverLocation}`));
            }
        }
        catch (error) {
            req.log.error({ message: 'Error in apple callback', error: error });
            return reply.redirect(`${frontend}/visitor/login?error=oauth&server=${serverLocation}`);
        }
        const login = await loginCheck(KyselyServer.getInstance().db, '', '', result.bee_id);
        await startSession(req, login);
        reply.redirect(`${frontend}/visitor/login?server=${serverLocation}`);
        return reply;
    }
}
