/**
 * The nightly cleanup runs over the whole database, so this file must stay
 * after the files that use the data of earlier files.
 */
import dayjs from 'dayjs';
import { beforeAll, describe, expect, it } from 'vitest';

import { deleteHives } from '../../src/api/modules/hive.module.js';
import { cleanupDatabase } from '../../src/api/modules/maintenance.module.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import { demoUser } from '../utils.js';

const db = KyselyServer.getInstance().db;

describe('database cleanup', () => {
  let companyId: number;
  let beeId: number;

  async function addHive(
    name: string,
    deletedAt: Date | null,
    userId: number | null = companyId,
  ) {
    const result = await db
      .insertInto('hives')
      .values({
        name,
        user_id: userId,
        modus: true,
        deleted: deletedAt !== null,
        deleted_at: deletedAt,
      })
      .executeTakeFirstOrThrow();
    return Number(result.insertId);
  }

  async function addWaxOperation(hiveIds: number[]) {
    const result = await db
      .insertInto('wax_operations')
      .values({ date: new Date(), type: 'production', user_id: companyId })
      .executeTakeFirstOrThrow();
    const operationId = Number(result.insertId);
    await db
      .insertInto('wax_operation_hives')
      .values(
        hiveIds.map((hiveId) => ({
          operation_id: operationId,
          hive_id: hiveId,
        })),
      )
      .execute();
    return operationId;
  }

  async function existingHives(ids: number[]) {
    const rows = await db
      .selectFrom('hives')
      .select('id')
      .where('id', 'in', ids)
      .orderBy('id')
      .execute();
    return rows.map((row) => row.id);
  }

  async function linkedHives(operationId: number) {
    const rows = await db
      .selectFrom('wax_operations')
      .leftJoin(
        'wax_operation_hives',
        'wax_operation_hives.operation_id',
        'wax_operations.id',
      )
      .select(['wax_operations.id', 'wax_operation_hives.hive_id'])
      .where('wax_operations.id', '=', operationId)
      .orderBy('wax_operation_hives.hive_id')
      .execute();
    // The operation itself must stay.
    expect(rows.length).toBeGreaterThan(0);
    return rows.flatMap((row) => (row.hive_id === null ? [] : [row.hive_id]));
  }

  beforeAll(async () => {
    const member = await db
      .selectFrom('bees')
      .innerJoin('company_bee', 'company_bee.bee_id', 'bees.id')
      .select(['bees.id', 'company_bee.user_id'])
      .where('bees.email', '=', demoUser.email)
      .where('company_bee.user_id', 'is not', null)
      .executeTakeFirstOrThrow();
    beeId = member.id;
    companyId = member.user_id as number;
  });

  it('deletes old deleted hives that were in a wax operation', async () => {
    const expired = await addHive(
      'Cleanup expired',
      dayjs().subtract(2, 'month').toDate(),
    );
    const orphan = await addHive('Cleanup orphan', null, null);
    const recent = await addHive(
      'Cleanup recent',
      dayjs().subtract(1, 'day').toDate(),
    );
    const active = await addHive('Cleanup active', null);
    const operationId = await addWaxOperation([
      expired,
      orphan,
      recent,
      active,
    ]);

    await expect(cleanupDatabase(db)).resolves.toMatchObject({
      type: 'cleanup',
    });

    expect(await existingHives([expired, orphan, recent, active])).toEqual([
      recent,
      active,
    ]);
    expect(await linkedHives(operationId)).toEqual([recent, active]);
  });

  it('hard deletes a hive that is in a wax operation', async () => {
    const hive = await addHive('Hard delete', null);
    const operationId = await addWaxOperation([hive]);

    await deleteHives(db, companyId, beeId, [hive], {
      hard: true,
      restore: false,
    });

    expect(await existingHives([hive])).toEqual([]);
    expect(await linkedHives(operationId)).toEqual([]);
  });
});
