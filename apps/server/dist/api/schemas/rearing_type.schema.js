import { z } from 'zod';
import { numberSchema } from '../utils/zod.util.js';
const typeDataSchema = z.object({
    name: z.string().min(1).max(45).optional(),
    note: z.string().max(2000).nullable().optional(),
});
export const patchBodySchema = z.object({
    ids: z.array(numberSchema).min(1),
    data: typeDataSchema,
});
export const postBodySchema = typeDataSchema.extend({
    name: z.string().min(1).max(45),
});
export const batchDeleteBodySchema = z.object({
    ids: z.array(numberSchema).min(1),
});
export const batchGetBodySchema = z.object({
    ids: z.array(numberSchema).min(1),
});
