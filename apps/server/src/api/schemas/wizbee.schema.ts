import { z } from 'zod';

import {
  SPEECH_LANGUAGES,
  SPEECH_MAX_CHARS,
} from '../../services/wizbee.speech.service.js';
import { WIZBEE_TOPICS } from '../../services/wizbee.stats.service.js';

export const wizBeeStreamBody = z.object({
  question: z.string().min(1).max(2000),
  /** Chosen by the client, so that it can cancel the running answer. */
  requestId: z.uuid().optional(),
  /** Voice output is on: the stream also sends a `speech` chunk in this language. */
  voice: z.enum(SPEECH_LANGUAGES).optional(),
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

export const wizBeeCancelResponse = z.object({
  /** False when the answer is not running (any more). */
  cancelled: z.boolean(),
});

export const wizBeeSpeechBody = z.object({
  text: z.string().trim().min(1).max(SPEECH_MAX_CHARS),
  language: z.enum(SPEECH_LANGUAGES),
});
export type WizBeeSpeechBody = z.infer<typeof wizBeeSpeechBody>;

export const wizBeeRatingBody = z.object({
  rating: z.enum(['up', 'down']),
  /** From the `done` chunk of the answer. */
  topic: z.enum(WIZBEE_TOPICS),
});
export type WizBeeRatingBody = z.infer<typeof wizBeeRatingBody>;

/** A chat that the user sends to b.tree on purpose. */
export const wizBeeChatFeedbackBody = z.object({
  topic: z.enum(WIZBEE_TOPICS),
  comment: z.string().trim().max(2000).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'model', 'tool']),
        /** Only the name of the tool for the role `tool`. */
        content: z.string().max(10_000),
      }),
    )
    .min(1)
    .max(50),
});
export type WizBeeChatFeedbackBody = z.infer<typeof wizBeeChatFeedbackBody>;

export const wizBeeFeedbackResponse = z.object({ saved: z.literal(true) });
