import { z } from 'zod';
export const postBodySchema = z
    .object({
    type_id: z.number().optional(),
    detail_id: z.number().optional(),
    position: z.number(),
    sleep_after: z.number().min(0).max(9000).optional(),
    sleep_before: z.number().min(0).max(9000).optional(),
})
    .loose();
export const deleteParamsSchema = z.object({
    id: z.string(),
});
export const updatePositionBodySchema = z.object({
    data: z.array(z.object({
        id: z.number(),
        position: z.number(),
        sleep_before: z.number(),
    })),
});
