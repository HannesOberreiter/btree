import { sql } from 'kysely';

import type { WizBeeToolName } from '../api/modules/wizbee_tools.module.js';
import type { Database } from '../types/database.types.js';
import type { StreamChunk } from './wizbee.service.js';
import { SPEECH_LANGUAGES } from './wizbee.speech.service.js';

export const WIZBEE_TOPICS = [
  'feeding',
  'treatment',
  'harvest',
  'checkup',
  'todo',
  'queen',
  'movement',
  'stock',
  'weather',
  'hive',
  'docs',
  'other',
] as const;
export type WizBeeTopic = (typeof WIZBEE_TOPICS)[number];

/** Topic of each tool. Null: the tool only helps others and has no topic. */
const TOOL_TOPICS: Record<WizBeeToolName, WizBeeTopic | null> = {
  listApiariesHives: 'hive',
  findHives: 'hive',
  createApiary: 'hive',
  patchApiary: 'hive',
  createHive: 'hive',
  patchHive: 'hive',
  getHiveDetail: 'hive',
  getHiveTasks: 'hive',
  getHiveStatistics: 'hive',
  listMovements: 'movement',
  createMovement: 'movement',
  patchMovement: 'movement',
  deleteMovement: 'movement',
  apiaryWeather: 'weather',
  listQueens: 'queen',
  createQueen: 'queen',
  patchQueen: 'queen',
  listCompanyUsers: null,
  fetchOptions: null,
  listTags: null,
  // The topic is the task type in the input, see `toolTopic`.
  fetchTasks: null,
  createFeed: 'feeding',
  patchFeed: 'feeding',
  softDeleteFeed: 'feeding',
  getFeedStatistics: 'feeding',
  calculateSugarWater: 'feeding',
  createHarvest: 'harvest',
  patchHarvest: 'harvest',
  softDeleteHarvest: 'harvest',
  getHarvestStatistics: 'harvest',
  createTreatment: 'treatment',
  patchTreatment: 'treatment',
  softDeleteTreatment: 'treatment',
  getTreatmentStatistics: 'treatment',
  createCheckup: 'checkup',
  patchCheckup: 'checkup',
  softDeleteCheckup: 'checkup',
  createTodo: 'todo',
  patchTodo: 'todo',
  batchDeleteTodo: 'todo',
  fetchCharges: 'stock',
  createCharge: 'stock',
  patchCharge: 'stock',
  softDeleteCharge: 'stock',
  fetchWaxLedger: 'stock',
  createWaxOperation: 'stock',
  reverseWaxOperation: 'stock',
  btreeDocumentation: 'docs',
};

const TASK_TOPICS: Record<string, WizBeeTopic> = {
  feed: 'feeding',
  treatment: 'treatment',
  harvest: 'harvest',
  checkup: 'checkup',
  todo: 'todo',
};

export type WizBeeResult =
  | 'ok'
  | 'stopped'
  | 'timeout'
  | 'too_many_steps'
  | 'too_much_data'
  | 'error';

interface StatsRow {
  metric: 'answer' | 'tool_error' | 'docs_missing' | 'feedback';
  topic: WizBeeTopic;
  language: string;
  detail: string;
}

function isToolName(name: string): name is WizBeeToolName {
  return Object.hasOwn(TOOL_TOPICS, name);
}

function toolTopic(name: string, input: unknown): WizBeeTopic | null {
  if (!isToolName(name)) return null;
  if (name === 'fetchTasks') {
    const task = (input as { task?: unknown } | null)?.task;
    return typeof task === 'string' ? (TASK_TOPICS[task] ?? null) : null;
  }
  return TOOL_TOPICS[name];
}

/** Lookups of hives and docs come before the real topic of most questions. */
function topicWeight(topic: WizBeeTopic): number {
  return ['other', 'docs', 'hive'].indexOf(topic) + 1 || 4;
}

/**
 * Collects what happened in one answer, without any text of the chat. It must
 * never keep tool input, tool output or error messages: they can have names.
 */
export class WizBeeStats {
  topic: WizBeeTopic = 'other';
  private result: WizBeeResult = 'ok';
  private readonly toolErrors: string[] = [];
  private isDocsMissing = false;

  add(chunk: StreamChunk): void {
    if (chunk.type === 'tool_call') {
      const topic = toolTopic(chunk.toolName ?? '', chunk.toolInput);
      if (topic && topicWeight(topic) >= topicWeight(this.topic)) {
        this.topic = topic;
      }
    } else if (chunk.type === 'tool_result') {
      this.addToolResult(chunk.toolName ?? '', chunk.toolOutput);
    } else if (chunk.type === 'error') {
      this.fail(chunk.errorCode ?? 'error');
    }
  }

  fail(result: WizBeeResult): void {
    this.result = result;
  }

  get isComplete(): boolean {
    return this.result === 'ok';
  }

  private addToolResult(toolName: string, output: unknown): void {
    if (!output || typeof output !== 'object') return;
    const { ok, error, noMatch, unavailable } = output as {
      ok?: unknown;
      error?: { code?: unknown };
      noMatch?: unknown;
      unavailable?: unknown;
    };
    // The model can invent a tool name from the text of the chat.
    const name = isToolName(toolName) ? toolName : 'unknown';
    if (ok === false) {
      const code = error?.code;
      this.toolErrors.push(
        `${name}:${typeof code === 'string' && /^[a-z_]{1,40}$/.test(code) ? code : 'unknown_error'}`,
      );
    } else if (toolName === 'btreeDocumentation') {
      if (noMatch === true) this.isDocsMissing = true;
      if (unavailable === true) {
        this.toolErrors.push(`${name}:upstream_unavailable`);
      }
    }
  }

  async save(db: Database, beeId: number): Promise<void> {
    const base = { topic: this.topic, language: await userLanguage(db, beeId) };
    await countStats(db, [
      { ...base, metric: 'answer', detail: this.result },
      ...this.toolErrors.map((detail) => ({
        ...base,
        metric: 'tool_error' as const,
        detail,
      })),
      ...(this.isDocsMissing
        ? [{ ...base, metric: 'docs_missing' as const, detail: '' }]
        : []),
    ]);
  }
}

/** UI language of the account. */
export async function userLanguage(
  db: Database,
  beeId: number,
): Promise<string> {
  const user = await db
    .selectFrom('bees')
    .select('lang')
    .where('id', '=', beeId)
    .executeTakeFirst();
  return SPEECH_LANGUAGES.find((lang) => lang === user?.lang) ?? 'other';
}

/** Add to the anonymous counts of today. */
export async function countStats(
  db: Database,
  rows: StatsRow[],
): Promise<void> {
  // One after the other: the same row can be in the list twice.
  for (const row of rows) {
    await db
      .insertInto('wizbee_daily_stats')
      .values({ ...row, day: sql<Date>`CURRENT_DATE()`, total: 1 })
      .onDuplicateKeyUpdate({ total: sql`total + 1` })
      .execute();
  }
}
