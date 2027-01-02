import { Buffer } from 'node:buffer';

import { Mistral } from '@mistralai/mistralai';

import { mistralAI } from '../config/environment.config.js';

/**
 * WizBee voice output: reads the short spoken summary of an answer aloud.
 *
 * The chat model writes the summary in a `<spoken>` tag at the start of its
 * answer (see `buildSpokenPrompt`). `SpokenFilter` takes the tag out of the text
 * stream, and `synthesizeSpeech` turns the summary into an MP3.
 */
const mistralClient = new Mistral({ apiKey: mistralAI.key });

/** Pinned, because the `-latest` alias can change the sound of the voices. */
const SPEECH_MODEL = 'voxtral-mini-tts-3-1';
const SPEECH_TIMEOUT_MS = 20_000;

/** Longest text that is spoken. A confirmation before a write needs the space. */
export const SPEECH_MAX_CHARS = 600;

export const SPEECH_LANGUAGES = ['de', 'en', 'fr', 'it'] as const;
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number];

/** Native Mistral preset voices. */
const VOICES: Record<SpeechLanguage, string> = {
  de: 'voice_481', // Heidi
  en: 'voice_590', // Harriet
  fr: 'voice_592', // Marie
  it: 'voice_482', // Lorenzo
};

/** Without the hint the voices pronounce "b.tree" wrong. English IPA only. */
const PHONEME_HINTS = { 'b.tree': ['b', 'i', 't', 'ɹ', 'i'] };

const LANGUAGE_NAMES: Record<SpeechLanguage, string> = {
  de: 'German',
  en: 'English',
  fr: 'French',
  it: 'Italian',
};

/**
 * Added to the system prompt when the user has the voice output on. The
 * language is fixed, because the voice is a native speaker of it. Without it
 * the model follows the language of the records, for example German feed types.
 */
export function buildSpokenPrompt(language: SpeechLanguage): string {
  const name = LANGUAGE_NAMES[language];
  return `
---

## Spoken Summary (voice output is ON)
Start every answer with a spoken summary in a \`<spoken>\` tag, then write the normal answer. Do this also when you only ask the user something. Only the text in the tag is read aloud; it is not displayed. Earlier answers in this chat are shown to you without the tag; write it anyway.
- Never write the tag together with a tool call.
- Write the spoken text in ${name}, also when names, types or records are in another language. The normal answer stays in the language of the user.
- One sentence, at most 20 words, only the most important result. The normal answer must be complete without it.
- Plain text: no Markdown, lists, IDs or abbreviations.
- Round numbers: "about 15 kilos", not "14.53 kg".
- Write dates with the month name, never as 2026-03-01.
- Write numbers that are colony/hive names digit by digit as words: "1608" → "one six zero eight", in ${name}.
- Do not say "b.tree".
- Exception: when you ask for confirmation before a write, the spoken text must name the action, all colonies/hives (or their count and the apiary), type, amount and date, and end with the question. It can have up to 3 sentences. The user may not look at the screen and must not confirm something they did not hear.
- Say every problem or warning in the spoken text too, for example that a colony/hive is inactive, or that something failed or was not saved.

Example (in English, write yours in ${name}):
<spoken>I will feed hive one six zero eight with 3 kilos of fondant on the 1st of March. Shall I save this?</spoken>
I will create this feed:
- Hive: 1608
- Feed type: Fondant
- Amount: 3 kg
- Date: 2026-03-01

Proceed?
`;
}

/**
 * Added to the question. Rules in the system prompt alone are too far away:
 * with German records the model then also speaks German to English users.
 */
export function spokenReminder(language: SpeechLanguage): string {
  const name = LANGUAGE_NAMES[language];
  return `\n\n[Voice output: start the answer with <spoken> in ${name}. When my message above is in ${name}, the complete answer and its closing question are in ${name} too. Otherwise only the tag is in ${name}.]`;
}

const OPEN_TAG = '<spoken>';
const CLOSE_TAG = '</spoken>';

/** Length of the longest end of `text` that can be the start of `tag`. */
function partialTagLength(text: string, tag: string): number {
  for (let n = Math.min(text.length, tag.length - 1); n > 0; n--) {
    if (tag.startsWith(text.slice(-n))) return n;
  }
  return 0;
}

/**
 * Separates the `<spoken>` tag from a text stream. A tag can be split over
 * several deltas, so a possible start of a tag is held back.
 */
export class SpokenFilter {
  private buffer = '';
  private inside = false;
  private spokenParts: string[] = [];
  private hasVisibleText = false;

  /** Add a delta. Returns the text that can be displayed now. */
  push(delta: string): string {
    this.buffer += delta;
    let visible = '';
    for (;;) {
      const tag = this.inside ? CLOSE_TAG : OPEN_TAG;
      const index = this.buffer.indexOf(tag);
      if (index < 0) break;
      const before = this.buffer.slice(0, index);
      if (this.inside) this.spokenParts.push(before);
      else visible += before;
      this.buffer = this.buffer.slice(index + tag.length);
      this.inside = !this.inside;
    }
    // The text of an open tag stays in the buffer until the tag closes.
    if (!this.inside) {
      const end = this.buffer.length - partialTagLength(this.buffer, OPEN_TAG);
      visible += this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end);
    }
    return this.show(visible);
  }

  /** End of the stream. Returns held back text, so no answer text is lost. */
  flush(): string {
    let rest = this.buffer;
    // An open tag ends here: show its text without a partial closing tag.
    if (this.inside) {
      rest = rest.slice(0, rest.length - partialTagLength(rest, CLOSE_TAG));
    }
    this.buffer = '';
    this.inside = false;
    // The model wrote only the tag: show its text, never an empty answer.
    if (!rest.trim() && !this.hasVisibleText) rest = this.spoken;
    return this.show(rest);
  }

  get spoken(): string {
    return this.spokenParts.join(' ').replace(/\s+/g, ' ').trim();
  }

  /** Drops the blank lines between the tag and the answer. */
  private show(text: string): string {
    const shown = this.hasVisibleText ? text : text.trimStart();
    if (shown) this.hasVisibleText = true;
    return shown;
  }
}

/** Cut at a word, so the voice does not stop inside one. */
function limitSpeech(text: string): string {
  if (text.length <= SPEECH_MAX_CHARS) return text;
  const cut = text.slice(0, SPEECH_MAX_CHARS);
  const space = cut.lastIndexOf(' ');
  return space > 0 ? cut.slice(0, space) : cut;
}

/** Markdown to one line of plain sentences. */
function plainText(markdown: string): string {
  return markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+>]|#+|\d+\.)\s+/, '')
        .replace(/[*`#]|\b_|_\b/g, '')
        .trim(),
    )
    .filter(Boolean)
    .map((line) => (/[.!?:,;]$/.test(line) ? line : `${line}.`))
    .join(' ');
}

/**
 * The text to read aloud. Without a tag from the model it is the first
 * sentence of the answer. A question can be a confirmation before a write, so
 * then the whole answer is read.
 */
export function speechText(spoken: string, answer: string): string {
  if (spoken) return limitSpeech(spoken);
  const text = plainText(answer);
  if (text.includes('?')) return limitSpeech(text);
  // A dot after a digit is not an end: "am 3. März".
  const sentence = /^.*?(?:[!?]|(?<!\d)\.)(?=\s|$)/.exec(text);
  return limitSpeech(sentence?.[0] ?? text);
}

/** Returns the spoken text as MP3. */
export async function synthesizeSpeech(
  text: string,
  language: SpeechLanguage,
): Promise<Buffer> {
  const response = await mistralClient.audio.speech.complete(
    {
      model: SPEECH_MODEL,
      input: text,
      voiceId: VOICES[language],
      responseFormat: 'mp3',
      stream: false,
      phoneme_hints: PHONEME_HINTS,
    },
    { timeoutMs: SPEECH_TIMEOUT_MS },
  );
  return Buffer.from(response.audioData, 'base64');
}
