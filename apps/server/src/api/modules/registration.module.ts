import dayjs from 'dayjs';
import httpErrors from 'http-errors';

import type { Database } from '../../types/database.types.js';
import { autoFill } from './company_defaults.module.js';

export type AccountRegistrationInput = {
  companyName: string;
  email: string;
  lang: string;
  newsletter: boolean;
  source: string;
  password: string | null;
  salt: string | null;
  reset: string;
  state: number;
  webauthnUserId?: string;
  credential?: {
    id: string;
    publicKey: Uint8Array;
    counter: number;
    transports?: string[];
    name: string;
  };
};

export async function registerAccount(
  db: Database,
  input: AccountRegistrationInput,
) {
  const autofillLang = input.lang === 'de' ? 'de' : 'en';
  return db.transaction().execute(async (trx) => {
    const uniqueMail = await trx
      .selectFrom('bees')
      .select('id')
      .where('email', '=', input.email)
      .executeTakeFirst();
    if (uniqueMail) throw httpErrors.Conflict('email');

    if (input.credential) {
      const existing = await trx
        .selectFrom('webauthn_credentials')
        .select('id')
        .where('credential_id', '=', input.credential.id)
        .executeTakeFirst();
      if (existing) throw httpErrors.Forbidden('invalid passkey');
    }

    const userInsert = await trx
      .insertInto('bees')
      .values({
        email: input.email,
        lang: input.lang,
        newsletter: input.newsletter,
        source: input.source,
        password: input.password,
        salt: input.salt,
        reset: input.reset,
        state: input.state,
        ...(input.webauthnUserId && {
          webauthn_user_id: input.webauthnUserId,
        }),
      })
      .executeTakeFirstOrThrow();
    const beeId = Number(userInsert.insertId);
    const companyInsert = await trx
      .insertInto('companies')
      .values({
        name: input.companyName,
        paid: dayjs().add(31, 'day').toDate(),
      })
      .executeTakeFirstOrThrow();
    const companyId = Number(companyInsert.insertId);
    await trx
      .insertInto('company_bee')
      .values({ bee_id: beeId, user_id: companyId })
      .execute();
    await autoFill(trx, companyId, autofillLang);

    if (input.credential) {
      await trx
        .insertInto('webauthn_credentials')
        .values({
          bee_id: beeId,
          credential_id: input.credential.id,
          public_key: Buffer.from(input.credential.publicKey),
          counter: input.credential.counter,
          transports: JSON.stringify(input.credential.transports ?? []),
          name: input.credential.name,
        })
        .execute();
    }
    return beeId;
  });
}
