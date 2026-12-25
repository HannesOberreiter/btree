import { z } from 'zod';

import { breedingSystemSchema } from './company.schema.js';

export const breedingExportQuerySchema = z.object({
  /** Test year. The export lists the queens born before the test year. */
  year: z.coerce.number().int().min(1990).max(2100),
  /**
   * Only queens born in this year. Without it, all queens born before the
   * test year. A birth year from the test year on gives an empty list.
   */
  birth_year: z.coerce.number().int().min(1950).max(2100).optional(),
});
export type BreedingExportQuery = z.infer<typeof breedingExportQuerySchema>;

const nullableNumber = z.number().nullable();

export const breedingExportRowSchema = z.object({
  queen_id: z.number(),
  name: z.string().nullable(),
  /** Birth day of the queen, `YYYY-MM-DD`. */
  date: z.string().nullable(),
  /** Placements of the queen in the test year, cut to the year. */
  placements: z.array(
    z.object({
      hive_id: z.number(),
      hive_name: z.string().nullable(),
      /** Apiary of the hive on `from_date`. */
      apiary_id: z.number().nullable(),
      apiary_name: z.string().nullable(),
      from_date: z.string(),
      /** Exclusive end of the period. */
      to_date: z.string(),
    }),
  ),
  /** Days of the test year that the queen was in a hive. */
  days: z.number(),
  /** True if the queen was in a hive for all days of the test year. */
  full_year: z.boolean(),
  /** Number of checkups in the placements. */
  checkups: z.number(),
  /** True if a checkup has a breeding rating above the scale maximum 4. */
  above_max: z.boolean(),
  /** Mean of the values above 0; lowest value above 0 for swarm. */
  ratings: z.object({
    temper: nullableNumber,
    calm_comb: nullableNumber,
    swarm: nullableNumber,
    colony_strength: nullableNumber,
    spring_development: nullableNumber,
  }),
  /** Harvest sums per section; total is the sum of the four sections. */
  harvest: z.object({
    early: nullableNumber,
    summer: nullableNumber,
    late: nullableNumber,
    stock: nullableNumber,
    total: nullableNumber,
    /** Sum of the harvests whose type has no section. */
    unmapped: nullableNumber,
  }),
});
export type BreedingExportRow = z.infer<typeof breedingExportRowSchema>;

export const breedingExportResponseSchema = z.object({
  breeding_system: breedingSystemSchema,
  year: z.number(),
  results: z.array(breedingExportRowSchema),
});
