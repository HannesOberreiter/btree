import dayjs from 'dayjs';
import httpErrors from 'http-errors';
import { sql } from 'kysely';

import { shortenHistory } from '../../services/wizbee.history.service.js';
import type { ChatMessage } from '../../services/wizbee.history.service.js';
import { cancelChatRuns } from '../../services/wizbee.run.service.js';
import type { StreamChunk } from '../../services/wizbee.service.js';
import type { Database } from '../../types/database.types.js';

/** The owner of a chat in one company. Chats are private to this pair. */
export interface ChatOwner {
  beeId: number;
  companyId: number;
}

const MAX_LISTED_CHATS = 1000;
const MAX_STORED_MESSAGES = 500;
const MAX_TITLE_CHARS = 80;
export const CHAT_RETENTION_MONTHS = 12;

/**
 * Without the plugins: ParseJSONResultsPlugin also parses the strings inside
 * the messages, so a question or a tool result that looks like JSON would
 * come back as an object.
 */
function ownChats(db: Database, owner: ChatOwner) {
  return db
    .withoutPlugins()
    .selectFrom('wizbee_chats')
    .where('bee_id', '=', owner.beeId)
    .where('user_id', '=', owner.companyId);
}

/** Unix seconds, so that the time zone of the database does not matter. */
const lastActivity = sql<number>`UNIX_TIMESTAMP(last_activity)`.as(
  'lastActivity',
);

/** The driver can parse a JSON column itself, which is fine: only once. */
function parseMessages(value: unknown): ChatMessage[] {
  const messages: unknown =
    typeof value === 'string' ? JSON.parse(value) : value;
  return messages as ChatMessage[];
}

function serialize(messages: ChatMessage[]): string {
  return JSON.stringify(shortenHistory(messages.slice(-MAX_STORED_MESSAGES)));
}

export async function listChats(db: Database, owner: ChatOwner) {
  return await ownChats(db, owner)
    .select(['uuid as id', 'title', lastActivity])
    .orderBy('last_activity', 'desc')
    .orderBy('wizbee_chats.id', 'desc')
    .limit(MAX_LISTED_CHATS)
    .execute();
}

export async function getChat(db: Database, owner: ChatOwner, chatId: string) {
  const row = await ownChats(db, owner)
    .select(['uuid as id', 'title', 'messages', lastActivity])
    .where('uuid', '=', chatId)
    .executeTakeFirst();
  if (!row) throw httpErrors.NotFound('Chat not found');
  return {
    ...row,
    messages: parseMessages(row.messages),
  };
}

/** Delete a chat and stop its running answer and its waiting questions. */
export async function deleteChat(
  db: Database,
  owner: ChatOwner,
  chatId: string,
): Promise<boolean> {
  // First: a waiting question would create the chat again.
  cancelChatRuns(owner.beeId, chatId);
  const result = await db
    .deleteFrom('wizbee_chats')
    .where('bee_id', '=', owner.beeId)
    .where('user_id', '=', owner.companyId)
    .where('uuid', '=', chatId)
    .executeTakeFirst();
  return Number(result.numDeletedRows) > 0;
}

/** Delete the chats of a member who leaves the company. */
export async function deleteChatsOfMember(db: Database, owner: ChatOwner) {
  await db
    .deleteFrom('wizbee_chats')
    .where('bee_id', '=', owner.beeId)
    .where('user_id', '=', owner.companyId)
    .execute();
}

/** Add messages to a saved chat. Returns the chat before, or null. */
async function appendMessages(
  db: Database,
  owner: ChatOwner,
  chatId: string,
  messages: ChatMessage[],
): Promise<ChatMessage[] | null> {
  return await db.transaction().execute(async (trx) => {
    const row = await ownChats(trx, owner)
      .select(['id', 'messages'])
      .where('uuid', '=', chatId)
      .forUpdate()
      .executeTakeFirst();
    if (!row) return null;
    const before = parseMessages(row.messages);
    await trx
      // The table has no updated_at, which a plugin adds.
      .withoutPlugins()
      .updateTable('wizbee_chats')
      .set({
        messages: serialize([...before, ...messages]),
        last_activity: sql`NOW()`,
      })
      .where('id', '=', row.id)
      .execute();
    return before;
  });
}

/**
 * Save a question before its answer starts, and get the history for the
 * model. The saved chat wins over the history of the client, because another
 * device can have continued the chat.
 */
export async function saveQuestion(
  db: Database,
  owner: ChatOwner,
  chatId: string,
  question: string,
  clientHistory: ChatMessage[],
  requestId?: string,
): Promise<ChatMessage[]> {
  const message: ChatMessage = {
    role: 'user',
    content: question,
    ...(requestId && { requestId }),
  };
  const before = await appendMessages(db, owner, chatId, [message]);
  if (before) return before;

  const messages = [...clientHistory, message];
  const title = (messages.find((m) => m.role === 'user')?.content ?? question)
    .replaceAll(/\s+/g, ' ')
    .trim();
  await db
    .insertInto('wizbee_chats')
    .values({
      uuid: chatId,
      bee_id: owner.beeId,
      user_id: owner.companyId,
      title: [...title].slice(0, MAX_TITLE_CHARS).join(''),
      messages: serialize(messages),
    })
    .execute();
  return clientHistory;
}

/**
 * Save an answer, also an incomplete one. A chat that was deleted while the
 * answer was running stays deleted.
 */
export async function saveAnswer(
  db: Database,
  owner: ChatOwner,
  chatId: string,
  answer: ChatMessage[],
): Promise<void> {
  if (answer.length > 0) await appendMessages(db, owner, chatId, answer);
}

export function chatRetentionDate(): Date {
  return dayjs().subtract(CHAT_RETENTION_MONTHS, 'month').toDate();
}

/** Collects the messages of one answer, in the same form as the web app. */
export class AnswerRecorder {
  readonly messages: ChatMessage[] = [];

  add(chunk: StreamChunk): void {
    const last = this.messages.at(-1);
    if (chunk.type === 'text') {
      if (last?.role === 'model') {
        last.content += chunk.content ?? '';
      } else {
        this.messages.push({ role: 'model', content: chunk.content ?? '' });
      }
    } else if (chunk.type === 'speech') {
      if (last?.role === 'model') last.speech = chunk.content ?? '';
    } else if (chunk.type === 'tool_call') {
      const name = chunk.toolName ?? 'tool';
      this.messages.push({
        role: 'tool',
        content: name,
        toolName: name,
        toolInput: JSON.stringify(chunk.toolInput ?? {}),
        toolDone: true,
      });
    } else if (chunk.type === 'tool_result' && last?.role === 'tool') {
      // The tools run one after the other, so this is the last message.
      last.toolOutput = JSON.stringify(chunk.toolOutput ?? null);
    }
  }
}
