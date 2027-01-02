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

  it('deletes the wax data, charges and todos of a company without members only', async () => {
    async function addCompanyData(userId: number) {
      const insert = async (query: {
        executeTakeFirstOrThrow: () => Promise<{ insertId?: bigint }>;
      }) => Number((await query.executeTakeFirstOrThrow()).insertId);
      const product = await insert(
        db
          .insertInto('wax_products')
          .values({ name: 'Cleanup product', user_id: userId }),
      );
      const origin = await insert(
        db
          .insertInto('wax_origin_types')
          .values({ name: 'Cleanup origin', user_id: userId }),
      );
      const operation = await insert(
        db.insertInto('wax_operations').values({
          date: new Date(),
          type: 'production',
          counterparty: 'Cleanup counterparty',
          origin_type_id: origin,
          user_id: userId,
        }),
      );
      const reversal = await insert(
        db.insertInto('wax_operations').values({
          date: new Date(),
          type: 'correction',
          reversal_of_id: operation,
          user_id: userId,
        }),
      );
      const lot = await insert(
        db.insertInto('wax_lots').values({
          code: 'Cleanup lot',
          product_id: product,
          created_by_operation_id: operation,
          user_id: userId,
        }),
      );
      const hive = await addHive('Cleanup wax hive', null, userId);
      return {
        charges: [
          await insert(
            db.insertInto('charges').values({
              name: 'Cleanup charge',
              date: new Date(),
              user_id: userId,
            }),
          ),
        ],
        todos: [
          await insert(
            db.insertInto('todos').values({
              name: 'Cleanup todo',
              note: 'Cleanup note',
              date: new Date(),
              user_id: userId,
            }),
          ),
        ],
        wax_products: [product],
        wax_origin_types: [origin],
        wax_operations: [operation, reversal],
        wax_lots: [lot],
        wax_operation_hives: [
          await insert(
            db
              .insertInto('wax_operation_hives')
              .values({ operation_id: operation, hive_id: hive }),
          ),
        ],
        wax_operation_lines: [
          await insert(
            db.insertInto('wax_operation_lines').values({
              operation_id: operation,
              lot_id: lot,
              direction: 'output',
              quantity_kg: 2,
            }),
          ),
        ],
        wax_inventory_counts: [
          await insert(
            db.insertInto('wax_inventory_counts').values({
              operation_id: operation,
              lot_id: lot,
              ledger_quantity_kg: 0,
              counted_quantity_kg: 2,
              adjustment_kg: 2,
            }),
          ),
        ],
      };
    }
    type CompanyData = Awaited<ReturnType<typeof addCompanyData>>;
    async function existing(data: CompanyData) {
      const entries = await Promise.all(
        (Object.keys(data) as (keyof CompanyData)[]).map(async (table) => {
          const rows = await db
            .selectFrom(table)
            .select('id')
            .where('id', 'in', data[table])
            .orderBy('id')
            .execute();
          return [table, rows.map((row) => row.id)] as const;
        }),
      );
      return Object.fromEntries(entries);
    }

    const company = await db
      .insertInto('companies')
      .values({ name: `Cleanup without members ${Date.now()}` })
      .executeTakeFirstOrThrow();
    const abandoned = await addCompanyData(Number(company.insertId));
    const kept = await addCompanyData(companyId);
    expect(await existing(abandoned)).toEqual(abandoned);

    await cleanupDatabase(db);

    expect(await existing(abandoned)).toEqual({
      charges: [],
      todos: [],
      wax_products: [],
      wax_origin_types: [],
      wax_operations: [],
      wax_lots: [],
      wax_operation_hives: [],
      wax_operation_lines: [],
      wax_inventory_counts: [],
    });
    expect(await existing(kept)).toEqual(kept);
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
