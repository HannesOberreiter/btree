/**
 * The nightly cleanup runs over the whole database, so this file must stay
 * after the files that use the data of earlier files.
 */
import knex from 'knex';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import {
  down,
  up,
} from '../../db/migrations/20270102190000_cascade_account_settings_and_logins.js';
import AuthController from '../../src/api/controllers/auth.controller.js';
import { deleteUser } from '../../src/api/modules/account_deletion.module.js';
import { cleanupDatabase } from '../../src/api/modules/maintenance.module.js';
import { knexConfig } from '../../src/config/environment.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import { GoogleAuth } from '../../src/services/federated.service.js';

const db = KyselyServer.getInstance().db;
const migrationDb = knex(knexConfig);
let counter = 0;

/** Creates an account with a Google login and field settings. */
async function addAccount() {
  const key = `${Date.now()}-${++counter}`;
  const email = `federated-${key}@btree.at`;
  const bee = await db
    .insertInto('bees')
    .values({ email })
    .executeTakeFirstOrThrow();
  const beeId = Number(bee.insertId);
  const login = await db
    .insertInto('federated_credentials')
    .values({
      provider: 'google',
      provider_id: key,
      mail: email,
      bee_id: beeId,
    })
    .executeTakeFirstOrThrow();
  const settings = await db
    .insertInto('field_settings')
    .values({ settings: '{}', bee_id: beeId })
    .executeTakeFirstOrThrow();
  return {
    beeId,
    email,
    providerId: key,
    loginId: Number(login.insertId),
    settingsId: Number(settings.insertId),
  };
}
type Account = Awaited<ReturnType<typeof addAccount>>;

async function remaining(account: Account) {
  const [logins, settings] = await Promise.all([
    db
      .selectFrom('federated_credentials')
      .select('id')
      .where((eb) =>
        eb.or([
          eb('id', '=', account.loginId),
          eb('mail', '=', account.email),
          eb('provider_id', '=', account.providerId),
        ]),
      )
      .execute(),
    db
      .selectFrom('field_settings')
      .select('id')
      .where('id', '=', account.settingsId)
      .execute(),
  ]);
  return { logins: logins.length, settings: settings.length };
}

/** Runs the Google callback for the Google account, returns the redirect. */
async function googleCallback(account: Account) {
  const { client } = GoogleAuth.getInstance();
  vi.spyOn(client, 'getToken').mockResolvedValue({
    tokens: { id_token: 'test-id-token' },
  } as never);
  vi.spyOn(client, 'verifyIdToken').mockResolvedValue({
    getPayload: () => ({
      sub: account.providerId,
      name: 'Returning Beekeeper',
      email: account.email,
    }),
  } as never);
  const redirect = vi.fn<(url: string) => void>();
  await AuthController.google(
    { query: { code: 'code' }, log: { error: vi.fn() } } as never,
    { redirect } as never,
  );
  expect(redirect).toHaveBeenCalledOnce();
  return new URL(redirect.mock.calls[0][0]);
}

describe('login data of deleted accounts', () => {
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => migrationDb.destroy());

  it('is deleted with the account, and the Google login can register again', async () => {
    const account = await addAccount();
    expect(await remaining(account)).toEqual({ logins: 1, settings: 1 });

    await deleteUser(db, account.beeId);

    expect(await remaining(account)).toEqual({ logins: 0, settings: 0 });
    const url = await googleCallback(account);
    expect(url.pathname).toBe('/visitor/register');
    expect(url.searchParams.get('email')).toBe(account.email);
    expect(url.searchParams.get('name')).toBe('Returning Beekeeper');
  });

  it('is deleted when the cleanup deletes the account', async () => {
    const account = await addAccount();

    await cleanupDatabase(db);

    expect(await remaining(account)).toEqual({ logins: 0, settings: 0 });
  });

  it('removes old rows without an account in the migration', async () => {
    const deleted = await addAccount();
    const kept = await addAccount();
    await down(migrationDb);
    try {
      await db.deleteFrom('bees').where('id', '=', deleted.beeId).execute();
      expect(await remaining(deleted)).toEqual({ logins: 1, settings: 1 });
      const url = await googleCallback(deleted);
      expect(url.pathname).toBe('/visitor/login');
      expect(url.searchParams.get('error')).toBe('oauth');
    } finally {
      await up(migrationDb);
    }

    expect(await remaining(deleted)).toEqual({ logins: 0, settings: 0 });
    expect(await remaining(kept)).toEqual({ logins: 1, settings: 1 });
    await deleteUser(db, kept.beeId);
  });
});
