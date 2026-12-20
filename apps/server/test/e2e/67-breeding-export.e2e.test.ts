import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { OPEN_END } from '../../src/api/utils/queen_placement.util.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';
import type { TestAgent } from '../utils.js';
import { createAuthenticatedAgent, demoUser } from '../utils.js';

const db = KyselyServer.getInstance().db;
const route = '/api/v1/breeding/export';

describe('/api/v1/breeding/export', () => {
  let agent: TestAgent;
  let companyId = 0;
  let breedingSystem: string | null = null;
  const apiaries: number[] = [];
  const hives: number[] = [];
  const queens: number[] = [];
  const types: number[] = [];
  const open = new Date(`${OPEN_END}T00:00:00Z`);

  async function addApiary(name: string) {
    const result = await db
      .insertInto('apiaries')
      .values({
        name,
        user_id: companyId,
        modus: true,
        latitude: 48.2,
        longitude: 16.4,
      })
      .executeTakeFirstOrThrow();
    const id = Number(result.insertId);
    apiaries.push(id);
    return id;
  }
  async function addHive(apiaryId: number) {
    const result = await db
      .insertInto('hives')
      .values({
        name: `Breeding hive ${hives.length}`,
        user_id: companyId,
        modus: true,
      })
      .executeTakeFirstOrThrow();
    const id = Number(result.insertId);
    hives.push(id);
    await db
      .insertInto('movedates')
      .values({
        apiary_id: apiaryId,
        hive_id: id,
        date: new Date('2020-01-01'),
      })
      .execute();
    return id;
  }
  async function addQueen(name: string, date: string, deleted = false) {
    const result = await db
      .insertInto('queens')
      .values({ name, user_id: companyId, date: new Date(date), deleted })
      .executeTakeFirstOrThrow();
    const id = Number(result.insertId);
    queens.push(id);
    return id;
  }
  async function place(
    queenId: number,
    hiveId: number,
    from: string,
    to?: string,
  ) {
    await db
      .insertInto('queen_placements')
      .values({
        queen_id: queenId,
        hive_id: hiveId,
        user_id: companyId,
        from_date: new Date(from),
        to_date: to ? new Date(to) : open,
      })
      .execute();
  }
  async function addType(name: string, section: string | null) {
    const result = await db
      .insertInto('harvest_types')
      .values({ name, user_id: companyId, breeding_section: section })
      .executeTakeFirstOrThrow();
    const id = Number(result.insertId);
    types.push(id);
    return id;
  }
  async function checkup(
    hiveId: number,
    date: string,
    values: Record<string, number>,
    state: { done?: boolean; deleted?: boolean; enddate?: string } = {},
  ) {
    await db
      .insertInto('checkups')
      .values({
        hive_id: hiveId,
        user_id: companyId,
        date: new Date(date),
        enddate: new Date(state.enddate ?? date),
        done: state.done ?? true,
        deleted: state.deleted ?? false,
        ...values,
      })
      .execute();
  }
  async function harvest(
    hiveId: number,
    date: string,
    typeId: number,
    amount: number,
    state: { done?: boolean; deleted?: boolean } = {},
  ) {
    await db
      .insertInto('harvests')
      .values({
        hive_id: hiveId,
        user_id: companyId,
        type_id: typeId,
        date: new Date(date),
        enddate: new Date(date),
        amount,
        done: state.done ?? true,
        deleted: state.deleted ?? false,
      })
      .execute();
  }
  function setSystem(value: string | null) {
    return db
      .updateTable('companies')
      .set({ breeding_system: value })
      .where('id', '=', companyId)
      .execute();
  }

  let first = 0;
  let second = 0;
  let older = 0;
  let firstApiary = 0;
  let secondApiary = 0;

  beforeAll(async () => {
    agent = await createAuthenticatedAgent();
    // The active company of the test account.
    const bee = await db
      .selectFrom('bees')
      .leftJoin('company_bee', 'company_bee.bee_id', 'bees.id')
      .select(['bees.saved_company', 'company_bee.user_id'])
      .where('bees.email', '=', demoUser.email)
      .orderBy('company_bee.user_id')
      .executeTakeFirstOrThrow();
    companyId = Number(bee.saved_company ?? bee.user_id);
    const company = await db
      .selectFrom('companies')
      .select('breeding_system')
      .where('id', '=', companyId)
      .executeTakeFirstOrThrow();
    breedingSystem = company.breeding_system;

    firstApiary = await addApiary('Breeding apiary A');
    secondApiary = await addApiary('Breeding apiary B');
    const [a, b, c, d, e] = [
      await addHive(firstApiary),
      await addHive(firstApiary),
      await addHive(firstApiary),
      await addHive(firstApiary),
      await addHive(firstApiary),
    ];
    // Hive b moves to apiary B before the queen moves in.
    await db
      .insertInto('movedates')
      .values({
        apiary_id: secondApiary,
        hive_id: b,
        date: new Date('2031-06-01'),
      })
      .execute();

    // Test year 2031: queens born in 2030.
    first = await addQueen('DE-44-101-1-2030', '2030-05-01');
    await place(first, a, '2030-06-01', '2031-07-01');
    await place(first, b, '2031-07-01');
    second = await addQueen('Not a code', '2030-05-01');
    await place(second, c, '2031-03-01');
    // Second test year.
    older = await addQueen('DE-44-101-2-2029', '2029-05-01');
    await place(older, d, '2031-01-01');
    // Born in the test year: not in the export.
    const young = await addQueen('DE-44-101-5-2031', '2031-05-01');
    await place(young, a, '2031-07-01', '2031-12-01');
    const removed = await addQueen('DE-44-101-3-2030', '2030-05-01', true);
    await place(removed, e, '2031-01-01');
    // The placement ends at the start of the test year (exclusive end).
    const ended = await addQueen('DE-44-101-4-2030', '2030-05-01');
    await place(ended, c, '2030-06-01', '2031-01-01');

    await checkup(a, '2030-12-01', { temper: 1 });
    await checkup(a, '2031-04-01', {
      temper: 3,
      swarm: 2,
      colony_strength: 4,
      spring_development: 3,
    });
    await checkup(a, '2031-05-01', { temper: 4, swarm: 3, calm_comb: 0 });
    // A task belongs to the queen of its date, not of its enddate.
    await checkup(a, '2031-06-30', { temper: 5 }, { enddate: '2031-07-05' });
    await checkup(b, '2031-06-25', { temper: 1 }, { enddate: '2031-07-02' });
    // The queen left hive a on 2031-07-01.
    await checkup(a, '2031-07-01', { temper: 1 });
    await checkup(b, '2031-08-01', { temper: 1 }, { done: false });
    await checkup(b, '2031-08-02', { temper: 1 }, { deleted: true });
    await checkup(b, '2031-09-01', { swarm: 1.5 });
    await checkup(d, '2031-04-01', { temper: 2 });

    const early = await addType('Breeding early', 'early');
    const stock = await addType('Breeding stock', 'stock');
    const plain = await addType('Breeding plain', null);
    await harvest(a, '2031-05-15', early, 10.5);
    await harvest(b, '2031-08-15', stock, 3);
    await harvest(b, '2031-08-16', plain, 7);
    await harvest(b, '2031-08-17', early, 100, { done: false });
    await harvest(b, '2031-08-18', early, 100, { deleted: true });
  });

  afterAll(async () => {
    await setSystem(breedingSystem);
    if (hives.length) {
      await db.deleteFrom('checkups').where('hive_id', 'in', hives).execute();
      await db.deleteFrom('harvests').where('hive_id', 'in', hives).execute();
      await db.deleteFrom('movedates').where('hive_id', 'in', hives).execute();
    }
    if (queens.length)
      await db.deleteFrom('queens').where('id', 'in', queens).execute();
    if (hives.length)
      await db.deleteFrom('hives').where('id', 'in', hives).execute();
    if (types.length)
      await db.deleteFrom('harvest_types').where('id', 'in', types).execute();
    if (apiaries.length)
      await db.deleteFrom('apiaries').where('id', 'in', apiaries).execute();
  });

  it('returns 400 without a breeding mode', async () => {
    await setSystem(null);
    const res = await agent.request('GET', route, undefined, { year: 2031 });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 for an invalid year', async () => {
    await setSystem('beebreed');
    const res = await agent.request('GET', route, undefined, { year: 'x' });
    expect(res.statusCode).toBe(400);
  });

  it('filters by birth year', async () => {
    await setSystem('beebreed');
    const ids = async (birthYear: number) => {
      const res = await agent.request('GET', route, undefined, {
        year: 2031,
        birth_year: birthYear,
      });
      expect(res.statusCode).toBe(200);
      return res.body.results
        .map((row: any) => row.queen_id)
        .filter((id: number) => [first, second, older].includes(id))
        .sort((x: number, y: number) => x - y);
    };
    expect(await ids(2030)).toEqual([first, second].sort((x, y) => x - y));
    expect(await ids(2029)).toEqual([older]);
    // Born in the test year: never in the export.
    expect(await ids(2031)).toEqual([]);
  });

  it('aggregates the test year per queen', async () => {
    await setSystem('beebreed');
    const res = await agent.request('GET', route, undefined, { year: 2031 });
    expect(res.statusCode).toBe(200);
    expect(res.body.breeding_system).toBe('beebreed');
    expect(res.body.year).toBe(2031);
    const rows = res.body.results.filter((row: any) =>
      queens.includes(row.queen_id),
    );
    // Only queens born before 2031, not deleted, and in a hive in 2031.
    expect(
      rows
        .map((row: any) => row.queen_id)
        .sort((x: number, y: number) => x - y),
    ).toEqual([first, second, older].sort((x, y) => x - y));

    const row = rows.find((item: any) => item.queen_id === first);
    expect(row).toMatchObject({
      name: 'DE-44-101-1-2030',
      date: '2030-05-01',
      days: 365,
      full_year: true,
      checkups: 4,
      above_max: true,
      ratings: {
        temper: 4,
        calm_comb: null,
        swarm: 1.5,
        colony_strength: 4,
        spring_development: 3,
      },
      harvest: {
        early: 10.5,
        summer: null,
        late: null,
        stock: 3,
        total: 13.5,
        unmapped: 7,
      },
    });
    expect(row.placements).toEqual([
      {
        hive_id: hives[0],
        hive_name: 'Breeding hive 0',
        apiary_id: firstApiary,
        apiary_name: 'Breeding apiary A',
        from_date: '2031-01-01',
        to_date: '2031-07-01',
      },
      {
        hive_id: hives[1],
        hive_name: 'Breeding hive 1',
        apiary_id: secondApiary,
        apiary_name: 'Breeding apiary B',
        from_date: '2031-07-01',
        to_date: '2032-01-01',
      },
    ]);

    const other = rows.find((item: any) => item.queen_id === second);
    expect(other).toMatchObject({
      days: 306,
      full_year: false,
      checkups: 0,
      above_max: false,
      ratings: { temper: null, swarm: null },
      harvest: { total: null, unmapped: null },
    });

    // The queen of the second test year has her own values.
    expect(rows.find((item: any) => item.queen_id === older)).toMatchObject({
      date: '2029-05-01',
      full_year: true,
      checkups: 1,
      ratings: { temper: 2 },
    });
  });
});
