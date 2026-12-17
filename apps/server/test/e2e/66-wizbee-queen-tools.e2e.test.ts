/**
 * WizBee/MCP tools createQueen and patchQueen: queens, their tags and their
 * moves into colonies / hives.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { executeWizBeeTool } from '../../src/api/modules/wizbee_tools.module.js';
import { ROLES } from '../../src/config/constants.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import type { TestAgent } from '../utils.js';
import { createAuthenticatedAgent, demoUser } from '../utils.js';

const db = KyselyServer.getInstance().db;

interface Queen {
  id: number;
  name: string;
  mark_colour: string | null;
  date: string;
  modus: boolean;
  modus_date: string;
  hive_id: number | null;
  move_date: string | null;
  tags: { id: number }[];
}

describe('WizBee createQueen and patchQueen', () => {
  const suffix = String(Date.now());
  let agent: TestAgent;
  let context: { userId: number; beeId: number; rank: 1 };
  let queenId: number;
  let queenTagId: number;
  let hiveTagId: number;
  let hiveIds: number[];
  let oldQueenId: number;
  let newQueenId: number;

  async function createTag(name: string, types: string[]) {
    const res = await agent.request('POST', '/api/v1/tag', { name, types });
    expect(res.statusCode).toEqual(200);
    return res.body as { id: number; user_id: number };
  }

  async function getQueen(id: number) {
    const res = await agent.request('POST', '/api/v1/queen/batchGet', {
      ids: [id],
    });
    expect(res.statusCode).toEqual(200);
    return res.body[0] as Queen;
  }

  beforeAll(async () => {
    agent = await createAuthenticatedAgent();
    const queenTag = await createTag(`Patch queen ${suffix}`, ['queen']);
    queenTagId = queenTag.id;
    hiveTagId = (await createTag(`Patch hive ${suffix}`, ['hive'])).id;
    const bee = await db
      .selectFrom('bees')
      .select('id')
      .where('email', '=', demoUser.email)
      .executeTakeFirstOrThrow();
    context = { userId: queenTag.user_id, beeId: bee.id, rank: ROLES.admin };
    const created = await agent.request('POST', '/api/v1/queen', {
      name: `Patch ${suffix}`.slice(0, 36),
      date: '2025-05-01',
    });
    expect(created.statusCode).toEqual(200);
    queenId = created.body[0] as number;

    // Own colonies / hives, so that no queen of other tests is in them.
    const apiaries = await agent.request('GET', '/api/v1/apiary', undefined, {
      limit: 1,
    });
    expect(apiaries.statusCode).toEqual(200);
    hiveIds = [];
    for (const name of ['A', 'B']) {
      const hive = (await executeWizBeeTool(
        db,
        'createHive',
        {
          name: `Q${name}${suffix}`.slice(0, 36),
          apiaryId: apiaries.body.results[0].id,
          initialMovementDate: '2025-01-01',
        },
        context,
      )) as { ids: number[] };
      hiveIds.push(hive.ids[0]);
    }
    const old = await agent.request('POST', '/api/v1/queen', {
      name: `Old ${suffix}`.slice(0, 36),
      hive_id: hiveIds[0],
      move_date: '2026-01-01',
    });
    expect(old.statusCode).toEqual(200);
    oldQueenId = old.body[0] as number;
  });

  afterAll(async () => {
    await agent.request('PATCH', '/api/v1/queen/batchDelete?hard=true', {
      ids: [queenId, oldQueenId, newQueenId].filter(Boolean),
    });
    await agent.request('PATCH', '/api/v1/hive/batchDelete?hard=true', {
      ids: hiveIds,
    });
    await agent.request('PATCH', '/api/v1/tag/batchDelete', {
      ids: [queenTagId, hiveTagId],
    });
  });

  it('patches name, mark colour, birth date and tags of a queen', async () => {
    const result = await executeWizBeeTool(
      db,
      'patchQueen',
      {
        ids: [queenId],
        name: 'Patched queen',
        markColour: 'blue',
        date: '2025-06-01',
        tagIds: [queenTagId],
      },
      context,
    );
    expect(result).toMatchObject({ success: true, updatedCount: 1 });
    const queen = await getQueen(queenId);
    expect(queen).toMatchObject({ name: 'Patched queen', mark_colour: 'blue' });
    expect(queen.date.slice(0, 10)).toEqual('2025-06-01');
    expect(queen.tags.map((tag) => tag.id)).toEqual([queenTagId]);

    // A call without tagIds keeps the tags, [] removes them.
    await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [queenId], note: 'Calm' },
      context,
    );
    expect((await getQueen(queenId)).tags.map((tag) => tag.id)).toEqual([
      queenTagId,
    ]);
    await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [queenId], tagIds: [] },
      context,
    );
    expect((await getQueen(queenId)).tags).toEqual([]);
  });

  it('records a queen as inactive since inactiveDate', async () => {
    const result = await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [queenId], active: false, inactiveDate: '2026-03-01' },
      context,
    );
    expect(result).toMatchObject({ success: true, updatedCount: 1 });
    const queen = await getQueen(queenId);
    expect(queen.modus).toBe(false);
    expect(queen.modus_date.slice(0, 10)).toEqual('2026-03-01');
  });

  it('rejects a tag that does not apply to queens', async () => {
    const result = await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [queenId], name: 'Not saved', tagIds: [hiveTagId] },
      context,
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'validation_error', status: 400 },
    });
    // The transaction rolls back, so the name does not change.
    expect((await getQueen(queenId)).name).toEqual('Patched queen');
  });

  it('creates a queen in a colony / hive and replaces its queen', async () => {
    const result = (await executeWizBeeTool(
      db,
      'createQueen',
      {
        name: 'New queen',
        date: '2026-01-15',
        hiveId: hiveIds[0],
        moveDate: '2026-02-01',
        tagIds: [queenTagId],
      },
      context,
    )) as { ids: number[] };
    expect(result.ids).toHaveLength(1);
    newQueenId = result.ids[0];
    const queen = await getQueen(newQueenId);
    expect(queen).toMatchObject({ name: 'New queen', hive_id: hiveIds[0] });
    expect(queen.move_date?.slice(0, 10)).toEqual('2026-02-01');
    expect(queen.tags.map((tag) => tag.id)).toEqual([queenTagId]);
    const old = await getQueen(oldQueenId);
    expect(old.modus).toBe(false);
    expect(old.modus_date.slice(0, 10)).toEqual('2026-02-01');
  });

  it('moves a queen to another colony / hive and out of it', async () => {
    let result = await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [newQueenId], hiveId: hiveIds[1], moveDate: '2026-03-01' },
      context,
    );
    expect(result).toMatchObject({ success: true, updatedCount: 1 });
    let queen = await getQueen(newQueenId);
    expect(queen.hive_id).toEqual(hiveIds[1]);
    expect(queen.move_date?.slice(0, 10)).toEqual('2026-03-01');

    result = await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [newQueenId], hiveId: null, moveDate: '2026-04-01' },
      context,
    );
    expect(result).toMatchObject({ success: true, updatedCount: 1 });
    queen = await getQueen(newQueenId);
    expect(queen.hive_id).toBeNull();
    expect(queen.modus).toBe(true);
  });

  it('rejects a move into a colony / hive of another company', async () => {
    const company = await db
      .insertInto('companies')
      .values({ name: `Queen hive other ${suffix}` })
      .executeTakeFirstOrThrow();
    const otherCompanyId = Number(company.insertId);
    const hive = await db
      .insertInto('hives')
      .values({ name: 'Foreign hive', user_id: otherCompanyId, modus: true })
      .executeTakeFirstOrThrow();
    const otherHiveId = Number(hive.insertId);
    try {
      const result = await executeWizBeeTool(
        db,
        'patchQueen',
        { ids: [newQueenId], hiveId: otherHiveId },
        context,
      );
      expect(result).toMatchObject({
        ok: false,
        error: { code: 'not_found', suggested_next_tool: 'findHives' },
      });
      expect((await getQueen(newQueenId)).hive_id).toBeNull();
    } finally {
      await db.deleteFrom('hives').where('id', '=', otherHiveId).execute();
      await db
        .deleteFrom('companies')
        .where('id', '=', otherCompanyId)
        .execute();
    }
  });

  it('points to fetchOptions for an unknown race', async () => {
    const result = (await executeWizBeeTool(
      db,
      'patchQueen',
      { ids: [newQueenId], raceId: 999_999_999 },
      context,
    )) as { error: { code: string; message: string } };
    expect(result.error.code).toEqual('not_found');
    expect(result.error.message).toContain('fetchOptions');
  });

  it('rejects queens of another company', async () => {
    const company = await db
      .insertInto('companies')
      .values({ name: `Patch queen other ${suffix}` })
      .executeTakeFirstOrThrow();
    const otherCompanyId = Number(company.insertId);
    const other = await db
      .insertInto('queens')
      .values({
        name: 'Foreign queen',
        user_id: otherCompanyId,
        date: new Date(),
      })
      .executeTakeFirstOrThrow();
    const otherQueenId = Number(other.insertId);
    try {
      const result = await executeWizBeeTool(
        db,
        'patchQueen',
        { ids: [otherQueenId], name: 'Taken over' },
        context,
      );
      expect(result).toMatchObject({
        ok: false,
        error: {
          code: 'no_records_affected',
          suggested_next_tool: 'listQueens',
        },
      });
      const queen = await db
        .selectFrom('queens')
        .select('name')
        .where('id', '=', otherQueenId)
        .executeTakeFirstOrThrow();
      expect(queen.name).toEqual('Foreign queen');
    } finally {
      await db.deleteFrom('queens').where('id', '=', otherQueenId).execute();
      await db
        .deleteFrom('companies')
        .where('id', '=', otherCompanyId)
        .execute();
    }
  });
});
