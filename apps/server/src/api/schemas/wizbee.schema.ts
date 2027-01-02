import { z } from 'zod';

import {
  SPEECH_LANGUAGES,
  SPEECH_MAX_CHARS,
} from '../../services/wizbee.speech.service.js';

export const wizBeeStreamBody = z.object({
  question: z.string().min(1).max(2000),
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

export const wizBeeSpeechBody = z.object({
  text: z.string().trim().min(1).max(SPEECH_MAX_CHARS),
  language: z.enum(SPEECH_LANGUAGES),
});
export type WizBeeSpeechBody = z.infer<typeof wizBeeSpeechBody>;
