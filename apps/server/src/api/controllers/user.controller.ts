import { randomUUID } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';
import httpErrors from 'http-errors';

import { KyselyServer } from '../../servers/kysely.server.js';
import { RedisServer } from '../../servers/redis.server.js';
import { MailService } from '../../services/mail.service.js';
import {
  deleteCompany,
  deleteUser,
} from '../modules/account_deletion.module.js';
import {
  buildUserAgent,
  createHashedPassword,
} from '../modules/auth.module.js';
import { requireMembership } from '../modules/company_user.module.js';
import {
  fetchUser,
  getPaidRank,
  reviewPassword,
} from '../modules/login.module.js';
import {
  createPasskeyRegistrationOptions,
  requireFreshPasskeyLogin,
  verifyPasskeyRegistration,
} from '../modules/passkey.module.js';
import { deleteSessions, listSessionKeys } from '../modules/session.module.js';
import type {
  PatchBody,
  DeleteBody,
  CheckPasswordBody,
  ChangeCompanyBody,
  DeleteFederatedCredentialsParams,
  AddFederatedCredentialsBody,
  DeleteRedisSessionParams,
  PasskeyDeleteParams,
  PasskeyRegisterBody,
} from '../schemas/user.schema.js';
import { redisValueToString } from '../utils/redis.util.js';

export default class UserController {
  static async getFederatedCredentials(
    req: FastifyRequest,
    _reply: FastifyReply,
  ) {
    return KyselyServer.getInstance()
      .db.selectFrom('federated_credentials')
      .selectAll()
      .where('bee_id', '=', req.session.user.bee_id)
      .execute();
  }

  static async deleteFederatedCredentials(
    req: FastifyRequest,
    _reply: FastifyReply,
  ) {
    const params = req.params as DeleteFederatedCredentialsParams;
    if (!params.id) {
      throw httpErrors.BadRequest('Missing id');
    }
    const result = await KyselyServer.getInstance()
      .db.deleteFrom('federated_credentials')
      .where('bee_id', '=', req.session.user.bee_id)
      .where('id', '=', params.id)
      .executeTakeFirst();
    return Number(result.numDeletedRows);
  }

  static async addFederatedCredentials(
    req: FastifyRequest,
    _reply: FastifyReply,
  ) {
    const body = req.body as AddFederatedCredentialsBody;
    if (!body.email) {
      throw httpErrors.BadRequest('Missing mail');
    }
    const db = KyselyServer.getInstance().db;
    const insert = await db
      .insertInto('federated_credentials')
      .values({
        bee_id: req.session.user.bee_id,
        provider: body.provider,
        mail: body.email,
      })
      .executeTakeFirstOrThrow();
    const data = await db
      .selectFrom('federated_credentials')
      .selectAll()
      .where('id', '=', Number(insert.insertId))
      .executeTakeFirstOrThrow();
    return { data };
  }

  static async registerPasskey(req: FastifyRequest, _reply: FastifyReply) {
    requireFreshPasskeyLogin(req);
    const body = req.body as PasskeyRegisterBody;
    const expectedChallenge = req.session.passkeyChallenge;
    if (!expectedChallenge) throw httpErrors.Forbidden('invalid passkey');
    delete req.session.passkeyChallenge;
    await req.session.save();

    const db = KyselyServer.getInstance().db;
    const beeId = req.session.user.bee_id;
    const id = await verifyPasskeyRegistration(
      db,
      beeId,
      expectedChallenge,
      body.response,
      body.name || buildUserAgent(req),
    );
    const passkey = await db
      .selectFrom('webauthn_credentials')
      .select(['id', 'name', 'created_at', 'last_used_at'])
      .where('id', '=', id)
      .where('bee_id', '=', beeId)
      .executeTakeFirstOrThrow();
    const user = await db
      .selectFrom('bees')
      .select(['email', 'lang', 'username'])
      .where('id', '=', beeId)
      .executeTakeFirstOrThrow();
    await MailService.getInstance().sendMail({
      to: user.email,
      lang: user.lang,
      subject: 'passkey_added',
      name: user.username,
      replacements: { passkey_name: passkey.name },
    });
    return passkey;
  }

  static async deletePasskey(req: FastifyRequest, _reply: FastifyReply) {
    const { id } = req.params as PasskeyDeleteParams;
    const result = await KyselyServer.getInstance()
      .db.deleteFrom('webauthn_credentials')
      .where('id', '=', id)
      .where('bee_id', '=', req.session.user.bee_id)
      .executeTakeFirst();
    const deleted = Number(result.numDeletedRows);
    if (deleted === 0) throw httpErrors.NotFound();
    return deleted;
  }

  static async passkeys(req: FastifyRequest, _reply: FastifyReply) {
    return KyselyServer.getInstance()
      .db.selectFrom('webauthn_credentials')
      .select(['id', 'name', 'created_at', 'last_used_at'])
      .where('bee_id', '=', req.session.user.bee_id)
      .orderBy('created_at', 'asc')
      .execute();
  }

  static async passkeyOptions(req: FastifyRequest, _reply: FastifyReply) {
    const loginExpiresAt = requireFreshPasskeyLogin(req);
    const options = await createPasskeyRegistrationOptions(
      KyselyServer.getInstance().db,
      req.session.user.bee_id,
    );
    req.session.passkeyChallenge = options.challenge;
    await req.session.save();
    return {
      ...options,
      loginExpiresAt: new Date(loginExpiresAt).toISOString(),
    };
  }

  static async get(req: FastifyRequest, _reply: FastifyReply) {
    const db = KyselyServer.getInstance().db;
    const data = await fetchUser(db, '', req.session.user.bee_id);
    if (!data) throw httpErrors.NotFound();

    // Use the last visited company if membership still exists, otherwise the first.
    const selectedCompany =
      data.company.find((el) => el.id === data.saved_company) ??
      data.company[0];
    if (!selectedCompany) throw httpErrors.Unauthorized('no company');
    const company = selectedCompany.id;
    const { rank, paid } = await getPaidRank(db, data.id, company);

    // Do not resurrect a session destroyed (logout, revocation) while the
    // queries above were running. Check before modifying, as the session
    // plugin saves modified sessions on send.
    const exists = await RedisServer.client.exists(
      `btree_sess:${req.session.sessionId}`,
    );
    if (!exists) throw httpErrors.Unauthorized('Unauthorized');

    // Refresh in place: regenerating here would invalidate concurrent
    // requests that still carry the current session cookie.
    req.session.user = {
      ...req.session.user,
      user_id: company,
      paid,
      rank: rank as typeof req.session.user.rank,
      user_agent: buildUserAgent(req),
      last_visit: new Date(),
      ip: req.ip,
    };

    await req.session.save();

    return { ...data, demo: req.session.demo === true };
  }

  static async delete(req: FastifyRequest, _reply: FastifyReply) {
    const body = req.body as DeleteBody;
    const db = KyselyServer.getInstance().db;
    await reviewPassword(db, req.session.user.bee_id, body.password);
    const companies = await db
      .selectFrom('company_bee')
      .select('user_id')
      .where('bee_id', '=', req.session.user.bee_id)
      .execute();
    for (const company of companies) {
      if (!company.user_id) continue;
      const count = await db
        .selectFrom('company_bee')
        .select(db.fn.countAll<number>().as('count'))
        .where('user_id', '=', company.user_id)
        .executeTakeFirstOrThrow();
      if (count.count === 1) await deleteCompany(db, company.user_id);
    }

    const result = await deleteUser(db, req.session.user.bee_id);
    // End every web session, including the current one, so the deleted
    // identity cannot continue to use an existing cookie.
    await deleteSessions(req.session.user.bee_id);
    return result;
  }

  static async checkPassword(req: FastifyRequest, _reply: FastifyReply) {
    const body = req.body as CheckPasswordBody;
    if ('password' in body) {
      const result = await reviewPassword(
        KyselyServer.getInstance().db,
        req.session.user.bee_id,
        body.password,
      );
      return result;
    }
    return {};
  }

  static async patch(req: FastifyRequest, _reply: FastifyReply) {
    const body = req.body as PatchBody;
    const db = KyselyServer.getInstance().db;
    const { bee_id } = req.session.user;

    // A stolen session must not take over the account: a new e-mail or a
    // new password needs the current password.
    const current = await db
      .selectFrom('bees')
      .select('email')
      .where('id', '=', bee_id)
      .executeTakeFirst();
    if (!current) throw httpErrors.NotFound();
    const emailChanged =
      body.email !== undefined && body.email !== current.email;
    if ((emailChanged || body.newPassword) && body.password === undefined) {
      throw httpErrors.Forbidden('Password required');
    }

    let credentials:
      | Awaited<ReturnType<typeof createHashedPassword>>
      | undefined;
    if (body.password !== undefined) {
      await reviewPassword(db, bee_id, body.password);
      if (body.newPassword)
        credentials = await createHashedPassword(body.newPassword);
    }

    await db.transaction().execute(async (trx) => {
      if (body.saved_company !== undefined) {
        await requireMembership(trx, bee_id, body.saved_company);
      }
      await trx
        .updateTable('bees')
        .set({
          ...(emailChanged && { email: body.email }),
          ...(body.username !== undefined && { username: body.username }),
          ...(body.lang !== undefined && { lang: body.lang }),
          ...(body.format !== undefined && { format: body.format }),
          ...(body.saved_company !== undefined && {
            saved_company: body.saved_company,
          }),
          ...(body.sound !== undefined && { sound: body.sound }),
          ...(body.todo !== undefined && { todo: body.todo }),
          ...(body.acdate !== undefined && { acdate: body.acdate }),
          ...(body.newsletter !== undefined && { newsletter: body.newsletter }),
          ...(credentials && {
            password: credentials.password,
            salt: credentials.salt,
          }),
        })
        .where('id', '=', req.session.user.bee_id)
        .execute();
    });

    const user = await fetchUser(db, '', req.session.user.bee_id);
    if (!user) throw httpErrors.NotFound();
    if (credentials) {
      // End the other sessions, so a stolen session stops working.
      await deleteSessions(bee_id, req.session.sessionId);
      await MailService.getInstance().sendMail({
        to: user.email,
        lang: user.lang,
        subject: 'pw_reseted',
        name: user.username,
      });
    }
    return user;
  }

  static async changeCompany(req: FastifyRequest, _reply: FastifyReply) {
    const body = req.body as ChangeCompanyBody;
    const db = KyselyServer.getInstance().db;
    const result = await db.transaction().execute(async (trx) => {
      await requireMembership(trx, req.session.user.bee_id, body.saved_company);
      const update = await trx
        .updateTable('bees')
        .set({ saved_company: body.saved_company })
        .where('id', '=', req.session.user.bee_id)
        .executeTakeFirst();
      return Number(update.numUpdatedRows);
    });

    const data = await fetchUser(db, '', req.session.user.bee_id);
    if (!data) throw httpErrors.NotFound();
    const { rank, paid } = await getPaidRank(db, data.id, body.saved_company);

    (req as FastifyRequest & { bee_id: number }).bee_id =
      req.session.user.bee_id;
    const loginAt = req.session.login_at;
    await req.session.regenerate();
    req.session.login_at = loginAt;
    req.session.user = {
      bee_id: data.id,
      user_id: body.saved_company,
      paid,
      rank: rank as typeof req.session.user.rank,
      user_agent: buildUserAgent(req),
      last_visit: new Date(),
      uuid: randomUUID(),
      ip: req.ip,
    };
    await req.session.save();
    return { data, result };
  }

  static async getRedisSession(req: FastifyRequest, _reply: FastifyReply) {
    const keys = await listSessionKeys(req.session.user.bee_id);
    if (keys.length === 0) {
      return [];
    }
    const content = await RedisServer.client.mGet(keys);
    const result = content
      .map((el, index) => {
        if (!el) {
          return null;
        }
        const sessionJson = redisValueToString(el);
        const o = JSON.parse(sessionJson);
        if (!o.user) return null;
        o.id = keys[index];
        o.user.currentSession =
          o.user?.uuid && o.user?.uuid === req.session.user.uuid;
        return o;
      })
      .filter((el) => el !== null);
    return result;
  }

  static async deleteRedisSession(req: FastifyRequest, _reply: FastifyReply) {
    const { bee_id } = req.session.user;
    const { id } = req.params as DeleteRedisSessionParams;
    const lastPart = id.split(':').at(-1);
    const result = await RedisServer.client.del(
      `btree_sess:${bee_id}:${lastPart}`,
    );
    return result;
  }

  static async deleteOtherRedisSessions(
    req: FastifyRequest,
    _reply: FastifyReply,
  ) {
    return deleteSessions(req.session.user.bee_id, req.session.sessionId);
  }
}
