import dayjs from 'dayjs';
import httpErrors from 'http-errors';

import { Logger } from '../../services/logger.service.js';
import {
  countStats,
  userLanguage,
} from '../../services/wizbee.stats.service.js';
import type { Database } from '../../types/database.types.js';
import type {
  WizBeeChatFeedbackBody,
  WizBeeRatingBody,
} from '../schemas/wizbee.schema.js';

const MAX_CHATS_PER_DAY = 20;

/** Count a thumbs up or down. No user, company or chat text is stored. */
export async function rateAnswer(
  db: Database,
  beeId: number,
  { rating, topic }: WizBeeRatingBody,
) {
  await countStats(db, [
    {
      metric: 'feedback',
      topic,
      language: await userLanguage(db, beeId),
      detail: rating,
    },
  ]);
}

/** Store a chat that the user sends to b.tree on purpose. */
export async function saveChatFeedback(
  db: Database,
  actor: { beeId: number; companyId: number },
  { topic, comment, messages }: WizBeeChatFeedbackBody,
) {
  const { total } = await db
    .selectFrom('wizbee_feedback')
    .select((eb) => eb.fn.countAll<number | string>().as('total'))
    .where('bee_id', '=', actor.beeId)
    .where('created_at', '>', dayjs().subtract(1, 'day').toDate())
    .executeTakeFirstOrThrow();
  if (Number(total) >= MAX_CHATS_PER_DAY) {
    throw httpErrors.TooManyRequests('Too many chats sent today');
  }

  const row = {
    bee_id: actor.beeId,
    user_id: actor.companyId,
    topic,
    language: await userLanguage(db, actor.beeId),
    comment: comment || null,
    messages: JSON.stringify(messages),
  };
  try {
    await db.insertInto('wizbee_feedback').values(row).execute();
  } catch (error) {
    // A MySQL error has the query with the chat, so it must not get into the
    // server log.
    Logger.getInstance().log('error', 'Could not save the WizBee feedback', {
      code: (error as { code?: unknown } | null)?.code,
    });
    throw httpErrors.InternalServerError('Could not save the feedback');
  }
}

/** Delete the sent chats after 12 months, as the privacy policy says. */
export async function deleteOldChatFeedback(db: Database) {
  const result = await db
    .deleteFrom('wizbee_feedback')
    .where('created_at', '<=', dayjs().subtract(12, 'month').toDate())
    .executeTakeFirst();
  return {
    type: 'wizbee_feedback_cleanup',
    deleted: Number(result.numDeletedRows),
  };
}
