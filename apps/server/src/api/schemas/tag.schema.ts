import { z } from 'zod';

import { numberSchema } from '../utils/zod.util.js';
import { jsonDateSchema } from './common.schema.js';

export const tagEntityTypeSchema = z.enum([
  'apiary',
  'hive',
  'checkup',
  'treatment',
  'feed',
  'queen',
]);

const tagColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable();

const tagTypesSchema = z.array(tagEntityTypeSchema).min(1);

export const tagValuesSchema = z.object({
  name: z.string().trim().min(1).max(45).optional(),
  color: tagColorSchema.optional(),
  types: tagTypesSchema.optional(),
  modus: z.boolean().optional(),
});

export const tagCreateBodySchema = tagValuesSchema.extend({
  name: z.string().trim().min(1).max(45),
  types: tagTypesSchema,
});

export const tagPatchBodySchema = z.object({
  ids: z.array(numberSchema).min(1),
  data: tagValuesSchema.refine((data) => Object.keys(data).length > 0, {
    message: 'data needs at least one field',
  }),
});

export const tagIdsBodySchema = z.object({
  ids: z.array(numberSchema).min(1),
});

export const tagStatusBodySchema = z.object({
  ids: z.array(numberSchema).min(1),
  status: z.boolean(),
});

export const tagListQuerySchema = z.object({
  type: tagEntityTypeSchema.optional(),
  modus: z.boolean().nullable().optional(),
});

export const tagResponseSchema = z.object({
  id: z.number(),
  name: z.string(),
  color: z.string().nullable(),
  types: z.array(tagEntityTypeSchema),
  modus: z.boolean(),
  user_id: z.number(),
  created_at: jsonDateSchema.nullable(),
  updated_at: jsonDateSchema.nullable(),
});
export const tagListResponseSchema = z.array(tagResponseSchema);

/** Short form of a tag in the responses of the tagged entities. */
export const tagSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  color: z.string().nullable(),
});

/** Optional `tag_ids` input of a tagged entity; replaces all its tags. */
export const tagIdsInputSchema = z.array(numberSchema).max(50).optional();

export type TagEntityType = z.infer<typeof tagEntityTypeSchema>;
export type TagValues = z.infer<typeof tagValuesSchema>;
export type TagCreateBody = z.infer<typeof tagCreateBodySchema>;
export type TagPatchBody = z.infer<typeof tagPatchBodySchema>;
export type TagListQuery = z.infer<typeof tagListQuerySchema>;
export type TagSummary = z.infer<typeof tagSummarySchema>;
