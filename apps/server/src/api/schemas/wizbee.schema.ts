import { z } from 'zod';

import {
  SPEECH_LANGUAGES,
  SPEECH_MAX_CHARS,
} from '../../services/wizbee.speech.service.js';

export const wizBeeStreamBody = z.object({
  question: z.string().min(1).max(2000),
  /** Chosen by the client, so that it can cancel the running answer. */
  requestId: z.uuid().optional(),
  /** Save the question and its answer in this chat, or in a new one. */
  chatId: z.uuid().optional(),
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

export const wizBeeChatParams = z.object({ chatId: z.uuid() });

const wizBeeChatListItem = z.object({
  id: z.string(),
  title: z.string(),
  /** Unix time in seconds. */
  lastActivity: z.number(),
});
export const wizBeeChatListResponse = z.array(wizBeeChatListItem);

export const wizBeeChatResponse = wizBeeChatListItem.extend({
  /** Request ID of the answer that runs in this chat now, to stop it. */
  runningRequestId: z.string().nullable(),
  messages: z.array(
    z.object({
      role: z.enum(['user', 'model', 'tool']),
      content: z.string(),
      toolName: z.string().optional(),
      toolDone: z.boolean().optional(),
      toolOutput: z.string().optional(),
      toolInput: z.string().optional(),
      speech: z.string().optional(),
      /** Of a question: the request that sent it. */
      requestId: z.string().optional(),
    }),
  ),
});

export const wizBeeChatDeleteResponse = z.object({ deleted: z.boolean() });
