/**
 * Tags: company tag CRUD, the tag links of the tagged records, and the
 * WizBee/MCP tools listTags and tagIds.
 */
import { beforeAll, describe, expect, it } from 'vitest';

import { executeWizBeeTool } from '../../src/api/modules/wizbee_tools.module.js';
import { ROLES } from '../../src/config/constants.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import type { TestAgent } from '../utils.js';
import { createAuthenticatedAgent, demoUser } from '../utils.js';

const db = KyselyServer.getInstance().db;

interface Tag {
  id: number;
  name: string;
  color: string | null;
  types: string[];
  modus: boolean;
  user_id: number;
}

describe('tags', () => {
  const suffix = String(Date.now());
  let agent: TestAgent;
  let hiveTag: Tag;
  let apiaryTag: Tag;
  let hiveIds: number[];

  async function createTag(body: Record<string, unknown>) {
    const res = await agent.request('POST', '/api/v1/tag', body);
    expect(res.statusCode).toEqual(200);
    return res.body as Tag;
  }

  async function hiveTagIds(hiveId: number) {
    const res = await agent.request('POST', '/api/v1/hive/batchGet', {
      ids: [hiveId],
    });
    expect(res.statusCode).toEqual(200);
    return (res.body[0].tags as Tag[]).map((tag) => tag.id);
  }

  beforeAll(async () => {
    agent = await createAuthenticatedAgent();
    hiveTag = await createTag({
      name: `Queen seen ${suffix}`,
      color: '#ff8800',
      types: ['hive', 'apiary', 'feed'],
    });
    apiaryTag = await createTag({
      name: `Apiary only ${suffix}`,
      types: ['apiary'],
    });
    const hives = await agent.request('GET', '/api/v1/hive', undefined, {
      limit: 2,
      modus: true,
    });
    expect(hives.statusCode).toEqual(200);
    hiveIds = hives.body.results.map((hive: { id: number }) => hive.id);
    expect(hiveIds).toHaveLength(2);
  });

  it('creates a tag with its types', () => {
    expect(hiveTag).toMatchObject({
      color: '#ff8800',
      types: ['hive', 'apiary', 'feed'],
      modus: true,
    });
  });

  it('409 - rejects a duplicate name in the company', async () => {
    const res = await agent.request('POST', '/api/v1/tag', {
      name: hiveTag.name,
      types: ['hive'],
    });
    expect(res.statusCode).toEqual(409);
  });

  it('409 - rejects a rename to an existing name and a rename of several tags', async () => {
    const renamed = await agent.request('PATCH', '/api/v1/tag', {
      ids: [apiaryTag.id],
      data: { name: hiveTag.name },
    });
    expect(renamed.statusCode).toEqual(409);
    const several = await agent.request('PATCH', '/api/v1/tag', {
      ids: [hiveTag.id, apiaryTag.id],
      data: { name: `Both ${suffix}` },
    });
    expect(several.statusCode).toEqual(409);
  });

  it('400 - rejects an update without data', async () => {
    const res = await agent.request('PATCH', '/api/v1/tag', {
      ids: [apiaryTag.id],
      data: {},
    });
    expect(res.statusCode).toEqual(400);
  });

  it('400 - rejects an unknown type and an empty type list', async () => {
    for (const types of [['harvest'], []]) {
      const res = await agent.request('POST', '/api/v1/tag', {
        name: `Invalid ${suffix}`,
        types,
      });
      expect(res.statusCode).toEqual(400);
    }
  });

  it('lists only the tags of a type', async () => {
    const res = await agent.request('GET', '/api/v1/tag', undefined, {
      type: 'hive',
    });
    expect(res.statusCode).toEqual(200);
    const ids = res.body.map((tag: Tag) => tag.id);
    expect(ids).toContain(hiveTag.id);
    expect(ids).not.toContain(apiaryTag.id);
  });

  it('sets, replaces and removes the tags of hives', async () => {
    let res = await agent.request('PATCH', '/api/v1/hive', {
      ids: hiveIds,
      data: { tag_ids: [hiveTag.id] },
    });
    expect(res.statusCode).toEqual(200);
    expect(await hiveTagIds(hiveIds[0])).toEqual([hiveTag.id]);
    expect(await hiveTagIds(hiveIds[1])).toEqual([hiveTag.id]);

    // A patch without tag_ids keeps the tags.
    res = await agent.request('PATCH', '/api/v1/hive', {
      ids: [hiveIds[0]],
      data: { note: `Tagged ${suffix}` },
    });
    expect(res.statusCode).toEqual(200);
    expect(await hiveTagIds(hiveIds[0])).toEqual([hiveTag.id]);

    res = await agent.request('PATCH', '/api/v1/hive', {
      ids: [hiveIds[1]],
      data: { tag_ids: [] },
    });
    expect(res.statusCode).toEqual(200);
    expect(await hiveTagIds(hiveIds[1])).toEqual([]);
  });

  it('filters the hive list by tag', async () => {
    const res = await agent.request('GET', '/api/v1/hive', undefined, {
      filters: JSON.stringify([{ tag_id: hiveTag.id }]),
    });
    expect(res.statusCode).toEqual(200);
    expect(res.body.results.map((hive: { id: number }) => hive.id)).toEqual([
      hiveIds[0],
    ]);
    expect(res.body.results[0].tags).toEqual([
      { id: hiveTag.id, name: hiveTag.name, color: '#ff8800' },
    ]);
  });

  it('400 - rejects a tag that does not apply to the type', async () => {
    const res = await agent.request('PATCH', '/api/v1/hive', {
      ids: [hiveIds[0]],
      data: { tag_ids: [apiaryTag.id] },
    });
    expect(res.statusCode).toEqual(400);
    // The transaction rolls back, so the hive keeps its tags.
    expect(await hiveTagIds(hiveIds[0])).toEqual([hiveTag.id]);
  });

  it('400 - rejects a tag of another company', async () => {
    const otherCompany = await db
      .insertInto('companies')
      .values({ name: `Tags other ${suffix}` })
      .executeTakeFirstOrThrow();
    const otherCompanyId = Number(otherCompany.insertId);
    const otherTag = await db
      .insertInto('tags')
      .values({
        name: `Other company ${suffix}`,
        types: JSON.stringify(['hive']),
        user_id: otherCompanyId,
      })
      .executeTakeFirstOrThrow();
    const otherTagId = Number(otherTag.insertId);
    try {
      const res = await agent.request('PATCH', '/api/v1/hive', {
        ids: [hiveIds[0]],
        data: { tag_ids: [otherTagId] },
      });
      expect(res.statusCode).toEqual(400);
      expect(await hiveTagIds(hiveIds[0])).toEqual([hiveTag.id]);
    } finally {
      await db.deleteFrom('tags').where('id', '=', otherTagId).execute();
      await db
        .deleteFrom('companies')
        .where('id', '=', otherCompanyId)
        .execute();
    }
  });

  it('creates an apiary with tags', async () => {
    const res = await agent.request('POST', '/api/v1/apiary', {
      name: `Tagged apiary ${suffix}`,
      tag_ids: [apiaryTag.id, hiveTag.id],
    });
    expect(res.statusCode).toEqual(200);
    expect(res.body.tags.map((tag: Tag) => tag.id)).toEqual(
      [apiaryTag, hiveTag]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((tag) => tag.id),
    );
  });

  it('deletes the links of a type that the tag loses', async () => {
    const res = await agent.request('PATCH', '/api/v1/tag', {
      ids: [hiveTag.id],
      data: { types: ['apiary', 'feed'] },
    });
    expect(res.statusCode).toEqual(200);
    expect(await hiveTagIds(hiveIds[0])).toEqual([]);
    const links = await db
      .selectFrom('tag_links')
      .select('entity_type')
      .where('tag_id', '=', hiveTag.id)
      .execute();
    expect(links.map((link) => link.entity_type)).toEqual(['apiary']);
  });

  it('lists tags and sets tagIds through the WizBee tools', async () => {
    const bee = await db
      .selectFrom('bees')
      .select('id')
      .where('email', '=', demoUser.email)
      .executeTakeFirstOrThrow();
    const context = {
      userId: hiveTag.user_id,
      beeId: bee.id,
      rank: ROLES.admin,
    } as const;

    const listed = (await executeWizBeeTool(
      db,
      'listTags',
      { type: 'feed' },
      context,
    )) as { tags: { id: number }[] };
    expect(listed.tags.map((tag) => tag.id)).toContain(hiveTag.id);
    expect(listed.tags.map((tag) => tag.id)).not.toContain(apiaryTag.id);

    const created = (await executeWizBeeTool(
      db,
      'createFeed',
      {
        hiveIds: [hiveIds[0]],
        date: '2026-04-01',
        tagIds: [hiveTag.id],
      },
      context,
    )) as { ids: number[] };
    expect(created.ids).toHaveLength(1);
    const res = await agent.request('POST', '/api/v1/feed/batchGet', {
      ids: created.ids,
    });
    expect(res.statusCode).toEqual(200);
    expect(res.body[0].tags.map((tag: Tag) => tag.id)).toEqual([hiveTag.id]);

    const filtered = await agent.request('GET', '/api/v1/feed', undefined, {
      filters: JSON.stringify([{ tag_id: hiveTag.id }]),
    });
    expect(filtered.statusCode).toEqual(200);
    expect(
      filtered.body.results.map((feed: { id: number }) => feed.id),
    ).toEqual(created.ids);

    const rejected = (await executeWizBeeTool(
      db,
      'patchFeed',
      { ids: created.ids, tagIds: [apiaryTag.id] },
      context,
    )) as { error?: unknown };
    expect(rejected).toMatchObject({ error: { status: 400 } });
  });

  it('shows the tags of hives in the apiary detail and the WizBee hive tools', async () => {
    const hiveId = hiveIds[0];
    const tag = await createTag({
      name: `Hive tools ${suffix}`,
      types: ['hive'],
    });
    const patched = await agent.request('PATCH', '/api/v1/hive', {
      ids: [hiveId],
      data: { tag_ids: [tag.id] },
    });
    expect(patched.statusCode).toEqual(200);
    const hive = await agent.request('POST', '/api/v1/hive/batchGet', {
      ids: [hiveId],
    });
    expect(hive.statusCode).toEqual(200);
    const { name } = hive.body[0] as { name: string };
    const bee = await db
      .selectFrom('bees')
      .select('id')
      .where('email', '=', demoUser.email)
      .executeTakeFirstOrThrow();
    const context = {
      userId: tag.user_id,
      beeId: bee.id,
      rank: ROLES.read,
    } as const;
    const expected = [{ id: tag.id, name: tag.name }];

    const found = (await executeWizBeeTool(
      db,
      'findHives',
      { q: name },
      context,
    )) as {
      hives: {
        hiveId: number;
        apiary_id: number;
        apiary_name: string;
        tags: unknown;
      }[];
    };
    const foundHive = found.hives.find((item) => item.hiveId === hiveId);
    expect(foundHive?.tags).toEqual(expected);

    const listed = (await executeWizBeeTool(
      db,
      'listApiariesHives',
      { q: foundHive?.apiary_name },
      context,
    )) as {
      items: { id: number; hives: { id: number; tags: unknown }[] }[];
    };
    const apiary = listed.items.find(
      (item) => item.id === foundHive?.apiary_id,
    );
    expect(apiary?.hives.find((item) => item.id === hiveId)?.tags).toEqual([
      expect.objectContaining(expected[0]),
    ]);

    const apiaryDetail = await agent.request(
      'GET',
      `/api/v1/apiary/${foundHive?.apiary_id}`,
    );
    expect(apiaryDetail.statusCode).toEqual(200);
    expect(
      (apiaryDetail.body.hives as { id: number; tags: unknown }[]).find(
        (item) => item.id === hiveId,
      )?.tags,
    ).toEqual([expect.objectContaining(expected[0])]);

    const detail = (await executeWizBeeTool(
      db,
      'getHiveDetail',
      { hiveId },
      context,
    )) as { tags: unknown };
    expect(detail.tags).toEqual([expect.objectContaining(expected[0])]);

    await agent.request('PATCH', '/api/v1/tag/batchDelete', { ids: [tag.id] });
  });

  it('shows the tag names of queens in the listQueens tool', async () => {
    const queenTag = await createTag({
      name: `Breeding line ${suffix}`,
      types: ['queen'],
    });
    const bee = await db
      .selectFrom('bees')
      .select('id')
      .where('email', '=', demoUser.email)
      .executeTakeFirstOrThrow();
    const context = {
      userId: queenTag.user_id,
      beeId: bee.id,
      rank: ROLES.read,
    } as const;
    const created = await agent.request('POST', '/api/v1/queen', {
      name: `Tagged queen ${suffix}`,
      hive_id: hiveIds[0],
      move_date: '2026-01-01',
      tag_ids: [queenTag.id],
    });
    expect(created.statusCode).toEqual(200);
    const queenId = created.body[0] as number;

    const listed = (await executeWizBeeTool(
      db,
      'listQueens',
      { hiveId: hiveIds[0], location: 'all' },
      context,
    )) as { items: { queenId: number; tags: string }[] };
    expect(listed.items.find((item) => item.queenId === queenId)?.tags).toEqual(
      queenTag.name,
    );

    const filtered = await agent.request('GET', '/api/v1/queen', undefined, {
      filters: JSON.stringify([{ tag_id: queenTag.id }]),
    });
    expect(filtered.statusCode).toEqual(200);
    expect(
      filtered.body.results.map((queen: { id: number }) => queen.id),
    ).toEqual([queenId]);

    await agent.request('PATCH', '/api/v1/queen/batchDelete?hard=true', {
      ids: [queenId],
    });
    await agent.request('PATCH', '/api/v1/tag/batchDelete', {
      ids: [queenTag.id],
    });
  });

  it('deletes a tag with its links', async () => {
    const res = await agent.request('PATCH', '/api/v1/tag/batchDelete', {
      ids: [hiveTag.id, apiaryTag.id],
    });
    expect(res.statusCode).toEqual(200);
    expect(res.body).toEqual(2);
    const links = await db
      .selectFrom('tag_links')
      .select('id')
      .where('tag_id', 'in', [hiveTag.id, apiaryTag.id])
      .execute();
    expect(links).toEqual([]);
  });
});
