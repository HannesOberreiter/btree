/**
 * The demo rebuild creates the demo accounts and a demo company with
 * generated data, and a second rebuild replaces the company.
 */
import dayjs from 'dayjs';
import type { Knex } from 'knex';
import knex from 'knex';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deleteCompany } from '../../src/api/modules/account_deletion.module.js';
import {
  REARING_GRAFT_STEP,
  rearingHoursAfterGraft,
} from '../../src/api/modules/company_defaults.module.js';
import { rebuildDemoCompany } from '../../src/api/modules/demo.module.js';
import { generateDemoData } from '../../src/api/modules/demo_data.module.js';
import {
  OPEN_END,
  toDay,
  validatePlacements,
} from '../../src/api/utils/queen_placement.util.js';
import {
  DEMO_ACCOUNTS,
  DEMO_REVIEW_ACCOUNT,
} from '../../src/config/constants.config.js';
import { knexConfig } from '../../src/config/environment.config.js';
import { KyselyServer } from '../../src/servers/kysely.server.js';

const TODAY = '2026-06-15';
const accounts = DEMO_ACCOUNTS.de;

async function countRows(db: Knex, table: string, companyId: number) {
  const row = await db(table).where('user_id', companyId).count('* as count');
  return Number(row[0].count);
}

describe('demo rebuild', () => {
  let db: Knex;
  let otherBeeId: number;
  let otherCompanyId: number;
  let first: Awaited<ReturnType<typeof rebuildDemoCompany>>;
  let second: Awaited<ReturnType<typeof rebuildDemoCompany>>;

  beforeAll(async () => {
    db = knex(knexConfig);
    first = await rebuildDemoCompany(
      KyselyServer.getInstance().db,
      'de',
      TODAY,
    );
    // A company of another user that invited the viewer.
    [otherBeeId] = await db('bees').insert({
      email: `demo-other${Date.now()}@demo.at`,
    });
    [otherCompanyId] = await db('companies').insert({
      name: `DemoOther${Date.now()}`,
    });
    await db('company_bee').insert([
      { bee_id: otherBeeId, user_id: otherCompanyId, rank: 1 },
      { bee_id: first.viewerId, user_id: otherCompanyId, rank: 2 },
    ]);
    second = await rebuildDemoCompany(
      KyselyServer.getInstance().db,
      'de',
      TODAY,
    );
  });

  afterAll(async () => {
    const kysely = KyselyServer.getInstance().db;
    for (const companyId of [second.companyId, otherCompanyId])
      await deleteCompany(kysely, companyId);
    await db('field_settings')
      .whereIn('bee_id', [second.ownerId, second.viewerId])
      .delete();
    await db('bees')
      .whereIn('id', [second.ownerId, second.viewerId, otherBeeId])
      .delete();
    await db.destroy();
  });

  it('creates the accounts with the ranks admin and read-only', async () => {
    const bees = await db('bees')
      .whereIn('email', [accounts.owner, accounts.viewer])
      .select('id', 'email', 'lang', 'newsletter', 'saved_company');
    expect(bees).toHaveLength(2);
    for (const bee of bees) {
      expect(bee.lang).toBe('de');
      expect(Boolean(bee.newsletter)).toBe(false);
      expect(bee.saved_company).toBe(second.companyId);
    }
    const members = await db('company_bee')
      .where('user_id', second.companyId)
      .select('bee_id', 'rank');
    expect(members).toEqual(
      expect.arrayContaining([
        { bee_id: second.ownerId, rank: 1 },
        { bee_id: second.viewerId, rank: 3 },
      ]),
    );
    expect(members).toHaveLength(2);
  });

  it('inserts the generated data with premium', async () => {
    const company = await db('companies')
      .where('id', second.companyId)
      .first('name', 'paid');
    expect(company.name).toBe('Demo-Imkerei');
    expect(new Date(company.paid).getFullYear()).toBe(2028);
    for (const table of [
      'apiaries',
      'hives',
      'checkups',
      'feeds',
      'treatments',
      'harvests',
      'charges',
      'queens',
      'queen_placements',
      'todos',
      'rearings',
    ])
      expect(await countRows(db, table, second.companyId), table).toBe(
        second.rows[table as keyof typeof second.rows],
      );
    expect(second.rows.apiaries).toBe(7);
    expect(second.rows.hives).toBeGreaterThan(50);
    const scaleData = await db('scale_data')
      .join('scales', 'scales.id', 'scale_data.scale_id')
      .where('scales.user_id', second.companyId)
      .count('* as count');
    expect(Number(scaleData[0].count)).toBe(second.rows.scale_data);
    // One rearing method; each rearing starts at its grafting step.
    expect(await countRows(db, 'rearing_types', second.companyId)).toBe(1);
    const starts = await db('rearings')
      .join('rearing_steps', function () {
        this.on('rearing_steps.detail_id', 'rearings.detail_id').andOn(
          'rearing_steps.type_id',
          'rearings.type_id',
        );
      })
      .where('rearings.user_id', second.companyId)
      .select('rearing_steps.position');
    expect(starts.map((row) => row.position)).toEqual([
      REARING_GRAFT_STEP,
      REARING_GRAFT_STEP,
      REARING_GRAFT_STEP,
    ]);
    const years = await db('checkups')
      .where('user_id', second.companyId)
      .select(db.raw('YEAR(date) as year'))
      .groupBy('year')
      .orderBy('year');
    expect(years.map((row) => Number(row.year))).toEqual([2024, 2025, 2026]);
  });

  it('keeps the accounts and reports the deleted company', () => {
    expect(second.companyId).not.toBe(first.companyId);
    expect(second.ownerId).toBe(first.ownerId);
    expect(second.viewerId).toBe(first.viewerId);
    expect(second.reviewId).toBeUndefined();
    expect(second.deletedCompanies).toEqual([first.companyId]);
  });

  it('deletes the old demo company', async () => {
    expect(
      await db('companies').where('id', first.companyId).first(),
    ).toBeUndefined();
    expect(await countRows(db, 'hives', first.companyId)).toBe(0);
  });

  it('keeps the company of another user without the viewer', async () => {
    expect(second.leftCompanies).toEqual([otherCompanyId]);
    expect(
      await db('companies').where('id', otherCompanyId).first(),
    ).toBeDefined();
    expect(
      await db('company_bee')
        .where({ user_id: otherCompanyId, bee_id: second.viewerId })
        .first(),
    ).toBeUndefined();
  });
});

describe('demo rebuild with the review account', () => {
  let db: Knex;
  let first: Awaited<ReturnType<typeof rebuildDemoCompany>>;
  let second: Awaited<ReturnType<typeof rebuildDemoCompany>>;

  beforeAll(async () => {
    db = knex(knexConfig);
    const kysely = KyselyServer.getInstance().db;
    first = await rebuildDemoCompany(
      kysely,
      DEMO_REVIEW_ACCOUNT.language,
      TODAY,
    );
    second = await rebuildDemoCompany(
      kysely,
      DEMO_REVIEW_ACCOUNT.language,
      TODAY,
    );
  });

  afterAll(async () => {
    await deleteCompany(KyselyServer.getInstance().db, second.companyId);
    const beeIds = [second.ownerId, second.viewerId, second.reviewId ?? 0];
    await db('field_settings').whereIn('bee_id', beeIds).delete();
    await db('bees').whereIn('id', beeIds).delete();
    await db.destroy();
  });

  it('creates the review account with the rank user, not activated', async () => {
    const bee = await db('bees')
      .where('email', DEMO_REVIEW_ACCOUNT.email)
      .first('id', 'state', 'lang', 'saved_company');
    expect(bee).toMatchObject({
      id: second.reviewId,
      state: 0,
      lang: DEMO_REVIEW_ACCOUNT.language,
      saved_company: second.companyId,
    });
    expect(
      await db('company_bee')
        .where({ user_id: second.companyId, bee_id: second.reviewId })
        .first('rank'),
    ).toEqual({ rank: 2 });
    expect(
      await db('field_settings').where('bee_id', second.reviewId).first(),
    ).toBeDefined();
  });

  it('keeps the review account and deletes the old company', async () => {
    expect(second.reviewId).toBe(first.reviewId);
    expect(second.deletedCompanies).toEqual([first.companyId]);
    expect(second.leftCompanies).toEqual([]);
    expect(
      await db('companies').where('id', first.companyId).first(),
    ).toBeUndefined();
  });
});

describe('demo data generator', () => {
  it('gives the same data for the same date', () => {
    expect(generateDemoData('en', TODAY)).toEqual(
      generateDemoData('en', TODAY),
    );
  });

  it('gives valid queen placements', () => {
    const { data } = generateDemoData('de', TODAY);
    expect(() =>
      validatePlacements(
        data.queen_placements.map((row) => ({
          queen_id: Number(row.queen_id),
          hive_id: Number(row.hive_id),
          from_date: toDay(row.from_date) ?? '',
          to_date: toDay(row.to_date) ?? OPEN_END,
        })),
      ),
    ).not.toThrow();
  });

  it('changes hives, queens and locations only until today', () => {
    for (const today of [TODAY, '2027-01-01']) {
      const { data } = generateDemoData('de', today);
      const after = (value: unknown) =>
        typeof value === 'string' && value > today;
      expect(data.hives.filter((row) => after(row.modus_date))).toEqual([]);
      expect(data.queens.filter((row) => after(row.modus_date))).toEqual([]);
      expect(data.movedates.filter((row) => after(row.date))).toEqual([]);
      expect(
        data.queen_placements.filter(
          (row) => after(row.from_date) || after(row.to_date),
        ),
      ).toEqual([]);
    }
  });

  it('rears the queens of the requeening once a year', () => {
    const hatchDays = rearingHoursAfterGraft('de') / 24;
    const { data, rearings } = generateDemoData('de', '2027-01-01');
    expect(rearings.map((row) => row.name)).toEqual([
      'Zucht 2025',
      'Zucht 2026',
      'Zucht 2027',
    ]);
    for (const rearing of rearings.slice(0, 2)) {
      const hatchDate = dayjs(rearing.date)
        .add(hatchDays, 'day')
        .format('YYYY-MM-DD');
      const queens = data.queens.filter((row) => row.date === hatchDate);
      expect(queens.length).toBeGreaterThan(0);
      expect(queens.length).toBeLessThanOrEqual(rearing.mated);
      expect(rearing.mated).toBeLessThanOrEqual(rearing.hatch);
      expect(rearing.hatch).toBeLessThanOrEqual(rearing.larvae);
    }
    // Numbers after today stay 0.
    expect(rearings[2]).toMatchObject({ larvae: 0, hatch: 0, mated: 0 });
    const june = generateDemoData('de', TODAY).rearings[2];
    expect(june.larvae).toBeGreaterThan(0);
    expect(june.hatch).toBeGreaterThan(0);
    expect(june.mated).toBe(0);
  });

  it('marks only past records as done', () => {
    const { data } = generateDemoData('de', TODAY);
    for (const row of [...data.checkups, ...data.feeds, ...data.treatments])
      expect(row.done).toBe(String(row.date) <= TODAY);
    for (const row of data.todos)
      expect(row.done).toBe(String(row.date) < TODAY);
  });
});
