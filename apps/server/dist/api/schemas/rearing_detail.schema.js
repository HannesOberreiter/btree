import { z } from 'zod';
import { numberSchema } from '../utils/zod.util.js';
const detailDataSchema = z.object({
    job: z.string().min(1).max(50).optional(),
    hour: z.number().int().nullable().optional(),
    note: z.string().max(2000).nullable().optional(),
});
export const patchBodySchema = z.object({
    ids: z.array(numberSchema).min(1),
    data: detailDataSchema,
});
export const postBodySchema = detailDataSchema.extend({
    job: z.string().min(1).max(50),
});
export const batchDeleteBodySchema = z.object({
    ids: z.array(numberSchema).min(1),
});
export const batchGetBodySchema = z.object({
    ids: z.array(numberSchema).min(1),
});
