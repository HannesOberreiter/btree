import { z } from 'zod';

export const wizBeeStreamBody = z.object({
  question: z.string().min(1).max(2000),
  /** Chosen by the client, so that it can cancel the running answer. */
  requestId: z.uuid().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model', 'tool']),
        content: z.string(),
        toolName: z.string().optional(),
        toolDone: z.boolean().optional(),
        toolOutput: z.string().optional(),
        toolInput: z.string().optional(),
      }),
    )
    .optional(),
});
export type WizBeeStreamBody = z.infer<typeof wizBeeStreamBody>;

export const wizBeeCancelBody = z.object({ requestId: z.uuid() });
export type WizBeeCancelBody = z.infer<typeof wizBeeCancelBody>;

export const wizBeeCancelResponse = z.object({
  /** False when the answer is not running (any more). */
  cancelled: z.boolean(),
});
