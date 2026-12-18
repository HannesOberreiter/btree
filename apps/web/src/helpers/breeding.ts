// Breeding mode: a company setting. When it is on, it overrides the personal
// field settings of all members for the breeding ratings.

export const BREEDING_SYSTEMS = ['beebreed'] as const;
export type BreedingSystem = (typeof BREEDING_SYSTEMS)[number];

// Ratings that the breeding mode shows, and the scale of the breeding
// systems (1 worst to 4 best).
export const BREEDING_RATINGS = [
  'temper',
  'calm_comb',
  'swarm',
  'colony_strength',
  'spring_development'
] as const;
export const BREEDING_RATING_MAX = 4;

// Harvest sections of the breeding export (BeeBreed TEIL1, TEIL2, TEIL3 and
// VORRAT). The admin maps each harvest type to one section, or to none.
export const BREEDING_SECTIONS = ['early', 'summer', 'late', 'stock'] as const;
export type BreedingSection = (typeof BREEDING_SECTIONS)[number];

// BeeBreed queen code: country, association, breeder, number, birth year,
// separated by hyphens. Example: DE-44-101-1-2025.
const BEEBREED_CODE = /^([A-Z]{2})-(\d{1,2})-(\d{1,3})-(\d{1,5})-(\d{4})$/;

/**
 * Checks a queen name against the code format of the breeding system.
 * Returns the reason of the first problem, or null if the name is valid.
 * The year part must be the birth year, when the birth date is known.
 */
export function checkBreedingCode(
  system: BreedingSystem,
  name: string,
  birthDate?: string | null
): 'format' | 'year' | null {
  if (system !== 'beebreed') {
    return null;
  }
  const match = BEEBREED_CODE.exec(name.trim());
  if (!match) {
    return 'format';
  }
  // BeeBreed numbers start at 1.
  if (match.slice(2, 5).some(part => Number(part) === 0)) {
    return 'format';
  }
  if (birthDate && match[5] !== birthDate.slice(0, 4)) {
    return 'year';
  }
  return null;
}

// BeeBreed data import (supplement mode). The queen must exist in BeeBreed.
// The file has the queen code in `1A` and the values of one test year.
export const BEEBREED_URL = 'https://beebreed.eu';

export interface BreedingExportValues {
  name: string | null;
  /** Birth day of the queen, `YYYY-MM-DD`. */
  date: string | null;
  ratings: Record<(typeof BREEDING_RATINGS)[number], number | null>;
  harvest: Record<BreedingSection | 'total', number | null>;
}

export const BEEBREED_COLUMNS: {
  column: string;
  value: (row: BreedingExportValues) => number | null;
}[] = [
  { column: 'GESAMT', value: row => row.harvest.total },
  { column: 'TEIL1', value: row => row.harvest.early },
  { column: 'TEIL2', value: row => row.harvest.summer },
  { column: 'TEIL3', value: row => row.harvest.late },
  { column: 'VORRAT', value: row => row.harvest.stock },
  { column: 'SANFT', value: row => row.ratings.temper },
  { column: 'WABEN', value: row => row.ratings.calm_comb },
  { column: 'SCHWARM', value: row => row.ratings.swarm },
  { column: 'ENTWICK', value: row => row.ratings.spring_development },
  { column: 'VOLKSS', value: row => row.ratings.colony_strength }
];

/** Columns with a value for at least one queen. */
export function beebreedColumns(rows: BreedingExportValues[]) {
  return BEEBREED_COLUMNS.filter(({ value }) =>
    rows.some(row => value(row) !== null)
  );
}

/**
 * Columns that have a value for some queens only. BeeBreed deletes the
 * stored value of a queen with an empty cell.
 */
export function beebreedPartialColumns(rows: BreedingExportValues[]) {
  return beebreedColumns(rows)
    .map(({ column, value }) => ({
      column,
      queens: rows.filter(row => value(row) === null).map(row => row.name ?? '')
    }))
    .filter(({ queens }) => queens.length > 0);
}

/**
 * Number of the test year of a queen: 1 for a queen born in the year before
 * the test year, 2 or more for an older queen. Null without a birth day.
 */
export function beebreedTestYearNumber(date: string | null, year: number) {
  return date ? year - Number(date.slice(0, 4)) : null;
}

/** True for a later test year, which BeeBreed stores with `ZWEITLP`. */
export function isBeebreedLaterTestYear(
  row: BreedingExportValues,
  year: number
) {
  return (beebreedTestYearNumber(row.date, year) ?? 0) > 1;
}

function formatNumber(value: number | null) {
  return value === null ? '' : String(Math.round(value * 100) / 100);
}

/**
 * CSV for the BeeBreed data import: separator `;`, decimal point `.`, no
 * quotes. Columns without data are left out. When a queen is in a later test
 * year, the file has the test year in `JST` for all queens and `j` in
 * `ZWEITLP` for the queens in a later test year. Without such a queen, the
 * file has neither column, and BeeBreed uses birth year + 1.
 */
export function beebreedCsv(rows: BreedingExportValues[], year: number) {
  const columns = beebreedColumns(rows);
  const later = rows.some(row => isBeebreedLaterTestYear(row, year));
  const lines = [
    [
      '1A',
      ...(later ? ['JST', 'ZWEITLP'] : []),
      ...columns.map(({ column }) => column)
    ],
    ...rows.map(row => [
      (row.name ?? '').trim(),
      ...(later
        ? [String(year), isBeebreedLaterTestYear(row, year) ? 'j' : '']
        : []),
      ...columns.map(({ value }) => formatNumber(value(row)))
    ])
  ];
  return `${lines.map(line => line.join(';')).join('\r\n')}\r\n`;
}
