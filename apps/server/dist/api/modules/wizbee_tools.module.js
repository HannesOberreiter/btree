/* eslint-disable e18e/prefer-static-regex */
import httpErrors from 'http-errors';
import { z } from 'zod';
import { ROLES } from '../../config/constants.config.js';
import { Logger } from '../../services/logger.service.js';
import { createApiary, listApiaries, listApiaryHives, updateApiaries, } from '../modules/apiary.module.js';
import { createCharge, deleteCharges, listCharges, listChargeStock, updateCharges, } from '../modules/charge.module.js';
import { createCheckups, listCheckups, updateCheckups, } from '../modules/checkup.module.js';
import { listCompanyUsers } from '../modules/company_user.module.js';
import { createFeeds, listFeeds, updateFeeds } from '../modules/feed.module.js';
import { createHarvests, listHarvests, updateHarvests, } from '../modules/harvest.module.js';
import { createHives, getHiveDetail, getHiveTasks, listHives, updateHives, } from '../modules/hive.module.js';
import { createMovedates, deleteMovedates, listMovedates, updateMovedates, } from '../modules/movedate.module.js';
import { listOptions, optionTables } from '../modules/option.module.js';
import { createQueens, listQueens, updateQueens, } from '../modules/queen.module.js';
import { listHiveCountByApiary, listHiveCountTotal, listTaskStatisticsSummary, } from '../modules/statistic.module.js';
import { listTags } from '../modules/tag.module.js';
import { deleteTasks } from '../modules/task.module.js';
import { summarizeTaskAmounts, summarizeTaskStock, } from '../modules/task_stock.module.js';
import { createTodos, deleteTodos, listTodos, updateTodos, } from '../modules/todo.module.js';
import { createTreatments, listTreatments, updateTreatments, } from '../modules/treatment.module.js';
import { createWaxOperation, listWaxLots, listWaxOperations, summarizeWaxLots, reverseWaxOperation, } from '../modules/wax.module.js';
import { tagEntityTypeSchema } from '../schemas/tag.schema.js';
import { getApiaryTemperatureSum, getApiaryWeather } from './weather.module.js';
const TOOL_MAX_RANK = {
    listApiariesHives: ROLES.read,
    findHives: ROLES.read,
    createApiary: ROLES.admin,
    patchApiary: ROLES.admin,
    createHive: ROLES.admin,
    patchHive: ROLES.admin,
    listMovements: ROLES.read,
    createMovement: ROLES.user,
    patchMovement: ROLES.user,
    deleteMovement: ROLES.admin,
    apiaryWeather: ROLES.read,
    getHiveDetail: ROLES.read,
    listQueens: ROLES.read,
    createQueen: ROLES.user,
    patchQueen: ROLES.user,
    getHiveTasks: ROLES.read,
    listCompanyUsers: ROLES.read,
    fetchOptions: ROLES.read,
    listTags: ROLES.read,
    fetchTasks: ROLES.read,
    createFeed: ROLES.user,
    patchFeed: ROLES.user,
    softDeleteFeed: ROLES.user,
    createHarvest: ROLES.user,
    patchHarvest: ROLES.user,
    softDeleteHarvest: ROLES.user,
    createTreatment: ROLES.user,
    patchTreatment: ROLES.user,
    softDeleteTreatment: ROLES.user,
    createCheckup: ROLES.user,
    patchCheckup: ROLES.user,
    softDeleteCheckup: ROLES.user,
    createTodo: ROLES.user,
    patchTodo: ROLES.user,
    batchDeleteTodo: ROLES.admin,
    fetchCharges: ROLES.read,
    createCharge: ROLES.user,
    patchCharge: ROLES.user,
    softDeleteCharge: ROLES.user,
    fetchWaxLedger: ROLES.read,
    createWaxOperation: ROLES.user,
    reverseWaxOperation: ROLES.user,
    getHiveStatistics: ROLES.read,
    getHarvestStatistics: ROLES.read,
    getFeedStatistics: ROLES.read,
    getTreatmentStatistics: ROLES.read,
    btreeDocumentation: ROLES.read,
    calculateSugarWater: ROLES.read,
};
/** Read race and mating names from a listQueens detail row. */
function optionNames(row) {
    const name = (value) => typeof value === 'object' && value !== null && 'name' in value
        ? value.name
        : null;
    return { race: name(row.race), mating: name(row.mating) };
}
const GENERIC_HTTP_MESSAGE_RE = /^(?:not found|forbidden|unauthorized|bad request|conflict|payment required|too many requests)$/i;
/**
 * Error-message patterns that really mean "an ID referenced in the request
 * doesn't exist / doesn't belong to the current user" but that underlying
 * controllers throw as plain `Error()` (so they surface as status=500 in
 * classifyError). We treat them as `not_found` so the model gets the proper
 * hint ("resolve hiveIds via findHives") instead of an opaque 500.
 *
 * Extend this list when new "invisible 500" cases pop up in logs.
 */
const NOT_FOUND_MESSAGE_RE = /no (?:current )?location found for hive|hive not found|apiary not found|record not found/i;
/**
 * Typed identity helper so the 31 `tool({...})` call sites stay identical to
 * how they read when using the AI SDK.
 */
function tool(def) {
    return def;
}
const TOOL_META = {
    // Reads
    findHives: { recordLabel: 'hive' },
    getHiveDetail: { usesHiveIds: true, recordLabel: 'hive' },
    listQueens: { usesHiveIds: true, usesApiaryId: true, recordLabel: 'queen' },
    getHiveTasks: {
        usesHiveIds: true,
        usesApiaryId: true,
        recordLabel: 'hive/apiary',
    },
    apiaryWeather: { usesApiaryId: true, recordLabel: 'apiary' },
    fetchTasks: { usesApiaryId: true },
    listMovements: {
        usesHiveIds: true,
        usesApiaryId: true,
        recordLabel: 'movement',
    },
    // Apiaries, hives, and movements
    createApiary: { mutates: 'create', recordLabel: 'apiary' },
    patchApiary: {
        usesRecordIds: true,
        mutates: 'update',
        recordLabel: 'apiary',
    },
    createHive: {
        usesApiaryId: true,
        usesTypeId: true,
        mutates: 'create',
        recordLabel: 'hive',
    },
    patchHive: {
        usesHiveIds: true,
        usesTypeId: true,
        usesRecordIds: true,
        mutates: 'update',
        recordLabel: 'hive',
    },
    createMovement: {
        usesHiveIds: true,
        usesApiaryId: true,
        mutates: 'create',
        recordLabel: 'movement',
    },
    patchMovement: {
        usesApiaryId: true,
        usesRecordIds: true,
        mutates: 'update',
        recordLabel: 'movement',
    },
    deleteMovement: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'movement',
    },
    // Queens
    createQueen: {
        usesHiveIds: true,
        mutates: 'create',
        recordLabel: 'queen',
    },
    patchQueen: {
        usesHiveIds: true,
        usesRecordIds: true,
        mutates: 'update',
        recordLabel: 'queen',
    },
    // Mutations — feeds/harvests/treatments/checkups
    createFeed: {
        usesHiveIds: true,
        usesTypeId: true,
        mutates: 'create',
        recordLabel: 'feed',
    },
    patchFeed: {
        usesRecordIds: true,
        usesTypeId: true,
        mutates: 'update',
        recordLabel: 'feed',
    },
    softDeleteFeed: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'feed',
    },
    createHarvest: {
        usesHiveIds: true,
        usesTypeId: true,
        mutates: 'create',
        recordLabel: 'harvest',
    },
    patchHarvest: {
        usesRecordIds: true,
        usesTypeId: true,
        mutates: 'update',
        recordLabel: 'harvest',
    },
    softDeleteHarvest: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'harvest',
    },
    createTreatment: {
        usesHiveIds: true,
        usesTypeId: true,
        mutates: 'create',
        recordLabel: 'treatment',
    },
    patchTreatment: {
        usesRecordIds: true,
        usesTypeId: true,
        mutates: 'update',
        recordLabel: 'treatment',
    },
    softDeleteTreatment: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'treatment',
    },
    createCheckup: {
        usesHiveIds: true,
        usesTypeId: true,
        mutates: 'create',
        recordLabel: 'checkup',
    },
    patchCheckup: {
        usesRecordIds: true,
        usesTypeId: true,
        mutates: 'update',
        recordLabel: 'checkup',
    },
    softDeleteCheckup: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'checkup',
    },
    // Todos
    createTodo: { usesApiaryId: true, mutates: 'create', recordLabel: 'todo' },
    patchTodo: {
        usesRecordIds: true,
        usesApiaryId: true,
        mutates: 'update',
        recordLabel: 'todo',
    },
    batchDeleteTodo: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'todo',
    },
    // Charges
    createCharge: { usesTypeId: true, mutates: 'create', recordLabel: 'charge' },
    patchCharge: {
        usesRecordIds: true,
        usesTypeId: true,
        mutates: 'update',
        recordLabel: 'charge',
    },
    softDeleteCharge: {
        usesRecordIds: true,
        mutates: 'delete',
        recordLabel: 'charge',
    },
    // Wax ledger
    createWaxOperation: {
        usesHiveIds: true,
        usesTypeId: true,
        mutates: 'create',
        recordLabel: 'wax operation',
    },
    reverseWaxOperation: {
        usesRecordIds: true,
        mutates: 'create',
        recordLabel: 'wax operation',
    },
};
export function getWizBeeToolMutation(toolName) {
    return TOOL_META[toolName]?.mutates;
}
/** The tool that lists the records of a kind, with their IDs. */
const RECORD_LIST_TOOLS = {
    todo: 'fetchTasks',
    movement: 'listMovements',
    apiary: 'listApiariesHives',
    hive: 'findHives',
    queen: 'listQueens',
    'wax operation': 'fetchWaxLedger',
};
function recordListTool(recordLabel) {
    return RECORD_LIST_TOOLS[recordLabel ?? ''] ?? 'getHiveTasks';
}
/**
 * Build a hint + suggested_next_tool tailored to the tool and error class.
 */
function buildHint(toolName, code) {
    const meta = TOOL_META[toolName];
    if (!meta)
        return {};
    if (code === 'not_found' && meta.recordLabel === 'queen') {
        // The pre-check reports a wrong hiveId with its own message, so here a
        // race, mating or mother ID was not found.
        return {
            hint: 'An ID was not found for the current user. Take raceId and matingId from fetchOptions, motherId (a queenId) from listQueens, and hiveId from findHives.',
        };
    }
    if (code === 'not_found') {
        // Most common cause: caller passed a user-visible hive NUMBER instead of hiveId,
        // or used a stale/guessed ID.
        if (meta.usesHiveIds) {
            return {
                hint: 'One or more IDs could not be found for the current user. Hive NUMBERS (e.g. "1608") are NOT hiveIds — resolve the real hiveId via findHives (q=<hive name/number>) first. Also double-check the apiaryId via listApiariesHives.',
                suggested_next_tool: 'findHives',
            };
        }
        if (meta.usesApiaryId) {
            return {
                hint: 'Apiary not found for the current user. Resolve the real apiaryId first.',
                suggested_next_tool: 'listApiariesHives',
            };
        }
        if (meta.usesRecordIds) {
            return {
                hint: `One or more ${meta.recordLabel ?? 'record'} IDs do not exist (or belong to another user). List current records first to get valid IDs.`,
                suggested_next_tool: recordListTool(meta.recordLabel),
            };
        }
    }
    if (code === 'forbidden' && toolName === 'deleteMovement') {
        return {
            hint: "A hive's last movement cannot be deleted. Keep at least one movement for the hive.",
            suggested_next_tool: 'listMovements',
        };
    }
    if (code === 'validation_error' && meta.usesTypeId) {
        return {
            hint: 'A typeId / diseaseId / vetId is likely invalid for this user. Type IDs are user-scoped — fetch the current lookup lists to get valid IDs.',
            suggested_next_tool: 'fetchOptions',
        };
    }
    if (code === 'no_records_affected') {
        if (meta.mutates === 'create' && meta.usesHiveIds) {
            return {
                hint: `The request was accepted but 0 ${meta.recordLabel} records were created. Usually caused by hiveIds that do not belong to the current user. Resolve real hiveIds via findHives first.`,
                suggested_next_tool: 'findHives',
            };
        }
        if ((meta.mutates === 'update' || meta.mutates === 'delete') &&
            meta.usesRecordIds) {
            return {
                hint: `0 ${meta.recordLabel} records matched the provided IDs. IDs may be wrong, already deleted, or belong to another user. List current records first.`,
                suggested_next_tool: recordListTool(meta.recordLabel),
            };
        }
    }
    if (code === 'premium_required') {
        return {
            hint: "This action requires an active premium subscription on the user's account. Tell the user and stop — do not retry.",
        };
    }
    return {};
}
/**
 * Classify any thrown value (usually a fastify httpErrors.* instance) into a
 * stable, model-readable error code.
 */
function classifyError(err) {
    const anyErr = err;
    const status = typeof anyErr?.statusCode === 'number'
        ? anyErr.statusCode
        : typeof anyErr?.status === 'number'
            ? anyErr.status
            : 500;
    // httpErrors messages are already user-safe (shown to frontend users).
    const rawMessage = typeof anyErr?.message === 'string' && anyErr.message.length > 0
        ? anyErr.message
        : 'Request failed';
    let code;
    let message = rawMessage;
    switch (status) {
        case 400:
        case 422: {
            code = 'validation_error';
            break;
        }
        case 401:
        case 403: {
            code = 'forbidden';
            break;
        }
        case 402: {
            code = 'premium_required';
            break;
        }
        case 404: {
            code = 'not_found';
            break;
        }
        case 409: {
            code = 'conflict';
            break;
        }
        case 502:
        case 503:
        case 504: {
            code = 'upstream_unavailable';
            message = 'An upstream service is temporarily unavailable. Retry later.';
            break;
        }
        default: {
            if (status >= 500) {
                // Some controllers throw plain `Error`s for missing-ownership cases
                // (e.g. CheckupController: "No current location found for hive").
                // These are really not-found, but come through as status=500. Pattern
                // match on the message so the model gets a useful `findHives` hint
                // instead of an opaque "Internal error".
                if (NOT_FOUND_MESSAGE_RE.test(rawMessage)) {
                    code = 'not_found';
                    // keep the original message — it's user-safe and descriptive enough
                    // for the model to correct itself.
                }
                else {
                    code = 'unknown_error';
                    // Do not leak internal 5xx details.
                    message = 'Internal error while executing this tool.';
                }
            }
            else {
                code = 'validation_error';
            }
        }
    }
    return { code, status, message };
}
/**
 * Detect "silent no-op" results on mutations (e.g. createFeed returned ids: []).
 * Returns a ToolErrorEnvelope if suspicious, otherwise null.
 */
function detectNoRecordsAffected(toolName, result) {
    const meta = TOOL_META[toolName];
    if (!meta?.mutates)
        return null;
    const r = result;
    if (!r || typeof r !== 'object')
        return null;
    const createdZero = meta.mutates === 'create' && Array.isArray(r.ids) && r.ids.length === 0;
    const updatedZero = meta.mutates === 'update' && r.updatedCount === 0;
    const deletedZero = meta.mutates === 'delete' && r.deletedCount === 0;
    if (!createdZero && !updatedZero && !deletedZero)
        return null;
    const { hint, suggested_next_tool } = buildHint(toolName, 'no_records_affected');
    return {
        ok: false,
        error: {
            code: 'no_records_affected',
            status: 404,
            message: `0 ${meta.recordLabel ?? 'record'}s were affected. The IDs provided likely do not exist for this user.`,
            hint,
            suggested_next_tool,
        },
    };
}
/**
 * Pre-validate that all `hiveIds` (or single `hiveId`) in a tool input actually
 * exist for the current user. This catches the most common model mistake —
 * passing hive NAMES/numbers (e.g. 1402, 1614) instead of real hiveIds —
 * before* we invoke the underlying controller, which would otherwise fail
 * either silently (0 rows affected) or with a confusing 500 ("No current
 * location found for hive").
 *
 * Returns the list of hive IDs that were NOT found; an empty array means OK.
 */
async function findUnknownHiveIds(db, context, hiveIds) {
    if (hiveIds.length === 0)
        return [];
    const unique = [...new Set(hiveIds.filter((id) => Number.isFinite(id)))];
    if (unique.length === 0)
        return hiveIds;
    const rows = await db
        .selectFrom('hives')
        .select('id')
        .where('user_id', '=', context.userId)
        .where('id', 'in', unique)
        .execute();
    const found = new Set(rows.map((r) => r.id));
    return unique.filter((id) => !found.has(id));
}
/**
 * Same as above for a single `apiaryId`.
 */
async function isUnknownApiaryId(db, context, apiaryId) {
    if (!Number.isFinite(apiaryId))
        return true;
    const row = await db
        .selectFrom('apiaries')
        .select('id')
        .where('user_id', '=', context.userId)
        .where('id', '=', apiaryId)
        .executeTakeFirst();
    return !row;
}
/**
 * Run ownership pre-checks for a tool, based on its declared TOOL_META and
 * the shape of the input. Returns a ToolErrorEnvelope on failure, null on OK.
 *
 * We only check fields we can introspect statically (`hiveIds`, `hiveId`,
 * `apiaryId`). Tools whose meta flags don't line up with the input shape
 * simply pass through.
 */
async function preValidateOwnership(db, toolName, input, context) {
    const meta = TOOL_META[toolName];
    if (!meta || !input || typeof input !== 'object')
        return null;
    try {
        if (meta.usesHiveIds) {
            const raw = Array.isArray(input.hiveIds)
                ? input.hiveIds
                : typeof input.hiveId === 'number'
                    ? [input.hiveId]
                    : null;
            if (raw && raw.length > 0) {
                const unknown = await findUnknownHiveIds(db, context, raw.map((n) => Number(n)));
                if (unknown.length > 0) {
                    const { hint, suggested_next_tool } = buildHint(toolName, 'not_found');
                    return {
                        ok: false,
                        error: {
                            code: 'not_found',
                            status: 404,
                            message: `The following hiveIds do not belong to this user: ${unknown.join(', ')}. These look like hive NAMES / numbers, not database hiveIds. Resolve real hiveIds via findHives first.`,
                            hint,
                            suggested_next_tool: suggested_next_tool ?? 'findHives',
                        },
                    };
                }
            }
        }
        if (meta.usesApiaryId && typeof input.apiaryId === 'number') {
            if (await isUnknownApiaryId(db, context, input.apiaryId)) {
                const { hint } = buildHint(toolName, 'not_found');
                return {
                    ok: false,
                    error: {
                        code: 'not_found',
                        status: 404,
                        message: `apiaryId ${input.apiaryId} does not belong to this user. Resolve the real apiaryId first.`,
                        hint,
                        suggested_next_tool: 'listApiariesHives',
                    },
                };
            }
        }
    }
    catch (error) {
        // A failing pre-check must never block the tool — if the DB lookup errors
        // for any reason, just skip validation and let the controller decide.
        Logger.getInstance().log('warn', `preValidateOwnership for ${toolName} failed — skipping`, error);
    }
    return null;
}
/**
 * Maximum serialized size of a tool's result, in characters.
 *
 * Context budget math, kept at 131k tokens although the pinned model in
 * wizbee.service.ts has a larger window:
 *   - System prompt + tool schemas + history ≈ 15-25k tokens
 *   - Safe headroom for reasoning + output ≈ 10k tokens
 *   - That leaves ≥95k tokens for ALL tool results combined.
 * At ~4 chars/token, a result of 60,000 characters is about 15k tokens, so
 * about 6 full results fit. The cap counts characters of the serialized JSON
 * (UTF-16 code units, about 60 KB for Latin-script data). Paged tools fill
 * each page up to the cap; other tools ask the model to narrow its query or
 * use statistics tools instead.
 */
const MAX_TOOL_RESULT_CHARS = 60_000;
/**
 * If the result is too large to safely feed back into the LLM context,
 * return a structured error envelope telling the model to narrow the query.
 */
function enforceResultSize(toolName, result) {
    if (result && typeof result === 'object' && result.ok === false) {
        return result;
    }
    let size;
    try {
        size = JSON.stringify(result).length;
    }
    catch {
        return result;
    }
    if (size <= MAX_TOOL_RESULT_CHARS) {
        return result;
    }
    const hintByTool = {
        getHiveTasks: 'Tasks for this apiary are too many to return in one result. Call getHiveTasks once per hive, or use fetchTasks with apiaryId, which returns the records in pages.',
        listApiariesHives: 'One apiary has too many colonies / hives for one result. Use findHives with the apiary name to list its colonies / hives.',
        btreeDocumentation: "Documentation payload is too large. Summarize only the section relevant to the user's question instead of returning the whole document.",
    };
    const hint = hintByTool[toolName] ??
        'The result is too large to process. Ask the user to narrow the request (shorter date range, specific apiary, or a statistics tool instead of a detail fetch).';
    Logger.getInstance().log('warn', `Tool ${toolName} result oversized: ${size} chars > ${MAX_TOOL_RESULT_CHARS} — replacing with structured error`, undefined);
    const envelope = {
        ok: false,
        error: {
            code: 'validation_error',
            status: 413,
            message: `Result too large (${size.toLocaleString('en-US')} characters; limit ${MAX_TOOL_RESULT_CHARS.toLocaleString('en-US')}). Narrow the query or use a statistics tool.`,
            hint,
            suggested_next_tool: toolName === 'getHiveTasks' ? 'fetchTasks' : undefined,
        },
    };
    return envelope;
}
/** Upper limit for the matched sections, well below MAX_TOOL_RESULT_CHARS. */
const MAX_DOCUMENTATION_CHARS = 40_000;
const NO_SECTION_NOTE = 'No section matches the query';
/** The section headings with a hint to ask again with a query. */
function documentationOverview(documentation, note) {
    const headings = [...documentation.matchAll(/^#{2,3} .+$/gm)].map((match) => match[0]);
    return `${note} Call btreeDocumentation again with a query, for example a feature name from these sections, to get the matching sections.\n\n${headings.join('\n')}`;
}
function extractRelevantDocumentation(documentation, query) {
    const q = (query ?? '').toLowerCase();
    if (!q.trim())
        return documentationOverview(documentation, 'No query given. These are the sections of the b.tree documentation.');
    const headingMatches = [...documentation.matchAll(/^#{2,3} .+$/gm)];
    const sections = headingMatches.map((match, index) => ({
        heading: match[0],
        start: match.index ?? 0,
        end: index + 1 < headingMatches.length
            ? (headingMatches[index + 1].index ?? documentation.length)
            : documentation.length,
    }));
    const needles = new Set(q.split(/[^\p{L}\p{N}]+/u).filter((part) => part.length >= 4));
    const addNeedles = (values) => values.forEach((value) => needles.add(value));
    if (/premium|abo|preis|kosten|kostet|price|pricing|cost/.test(q))
        addNeedles(['costs', 'price', 'premium', 'basic']);
    if (/offline/.test(q))
        addNeedles(['offline']);
    if (/fütterungstyp|futtertyp|feeding type|feed type|behandlungstyp|ernte|kontroll|option|einstellung/.test(q))
        addNeedles([
            'options',
            'feeding',
            'treatment',
            'selection',
            'dropdown',
            'types',
        ]);
    if (/api|ical|calendar|kalender/.test(q))
        addNeedles(['api', 'ical', 'calendar']);
    const scored = sections
        .map((section) => {
        const text = documentation.slice(section.start, section.end);
        const haystack = `${section.heading}\n${text}`.toLowerCase();
        let score = 0;
        for (const needle of needles) {
            if (haystack.includes(needle))
                score += section.heading.toLowerCase().includes(needle) ? 6 : 1;
        }
        return { section, text, score };
    })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score || a.section.start - b.section.start);
    // Keep the best sections, at most 8, inside the size limit.
    const selected = [];
    let size = 0;
    for (const item of scored) {
        if (selected.length === 8)
            break;
        if (size + item.text.length > MAX_DOCUMENTATION_CHARS)
            continue;
        selected.push(item);
        size += item.text.length;
    }
    // A single matching section above the limit is cut, not skipped.
    if (selected.length === 0 && scored.length > 0)
        return scored[0].text.trim().slice(0, MAX_DOCUMENTATION_CHARS);
    if (selected.length === 0)
        return documentationOverview(documentation, `${NO_SECTION_NOTE} "${query}".`);
    return selected
        .sort((a, b) => a.section.start - b.section.start)
        .map((item) => item.text.trim())
        .join('\n\n---\n\n');
}
/**
 * Wrap a tool's `execute` so it never throws and returns structured errors.
 */
function wrapExecute(db, toolName, context, exec) {
    return async (input, opts) => {
        const maxRank = TOOL_MAX_RANK[toolName];
        if (maxRank === undefined) {
            Logger.getInstance().log('error', `Tool ${toolName} has no authorization policy`, { toolName });
            return {
                ok: false,
                error: {
                    code: 'authorization_policy_missing',
                    status: 500,
                    message: 'Tool authorization policy is missing',
                },
            };
        }
        if (context.rank < ROLES.admin || context.rank > maxRank) {
            Logger.getInstance().log('warn', `Tool ${toolName} rejected for rank ${context.rank}`, { toolName, rank: context.rank });
            return {
                ok: false,
                error: {
                    code: 'forbidden',
                    status: 403,
                    message: 'You do not have permission to use this tool',
                },
            };
        }
        // Fail fast on obviously-wrong hive/apiary IDs before we even touch the
        // real controller. This turns the common "model passed hive NAME as id"
        // mistake into a clean `not_found` envelope with a findHives suggestion,
        // instead of a confusing downstream 500.
        const preError = await preValidateOwnership(db, toolName, input, context);
        if (preError) {
            Logger.getInstance().log('warn', `Tool ${toolName} rejected by preValidateOwnership`, undefined);
            return preError;
        }
        try {
            const raw = await exec(input, opts);
            const result = enforceResultSize(toolName, raw);
            const silent = detectNoRecordsAffected(toolName, result);
            if (silent) {
                Logger.getInstance().log('warn', `Tool ${toolName} returned no_records_affected`, undefined);
                return silent;
            }
            return result;
        }
        catch (error) {
            const { code, status, message } = classifyError(error);
            const { hint, suggested_next_tool } = buildHint(toolName, code);
            // Full error goes to server logs; only sanitized fields go to the model.
            Logger.getInstance().log(status >= 500 ? 'error' : 'warn', `Tool ${toolName} failed: ${status} ${code}`, error);
            // If the upstream message is just the generic http-errors default
            // ("Not Found", "Forbidden", "Unauthorized", "Bad Request") — which carries
            // zero signal — prefer the tool-specific hint when we have one.
            const isGenericMessage = !message || GENERIC_HTTP_MESSAGE_RE.test(message.trim());
            const finalMessage = isGenericMessage && hint ? hint : message;
            const envelope = {
                ok: false,
                error: {
                    code,
                    status,
                    message: finalMessage,
                    hint: finalMessage === hint ? undefined : hint,
                    suggested_next_tool,
                },
            };
            return envelope;
        }
    };
}
/**
 * Wrap every tool in a tools record with the error-handling shim.
 */
function wrapTools(db, context, tools) {
    const out = {};
    for (const [name, t] of Object.entries(tools)) {
        const original = t.execute;
        if (typeof original === 'function') {
            out[name] = {
                ...t,
                execute: wrapExecute(db, name, context, original.bind(t)),
            };
        }
        else {
            out[name] = t;
        }
    }
    return out;
}
/**
 * Get the default date range for task queries
 * @returns Start date (2 months ago) and end date (2 months from now)
 */
function getDefaultDateRange() {
    const now = new Date();
    const dateStart = new Date(now);
    dateStart.setMonth(dateStart.getMonth() - 2);
    const dateEnd = new Date(now);
    dateEnd.setMonth(dateEnd.getMonth() + 2);
    return {
        dateStart: dateStart.toISOString().split('T')[0],
        dateEnd: dateEnd.toISOString().split('T')[0],
    };
}
/**
 * Start date used when the caller sets only `dateEnd` (for example a
 * "last action" query with `dateEnd` today). The default 2-month window
 * must not clamp those calls, otherwise tasks older than 2 months are
 * never found.
 */
const UNBOUNDED_START = '1970-01-01';
/**
 * Task types supported by the fetchTasks tool
 */
const TASK_TYPES = ['feed', 'treatment', 'harvest', 'checkup', 'todo'];
const RESULT_FORMATS = ['full', 'compact', 'csv'];
/** Maximum records for one call of a paged tool. */
const PAGE_MAX_LIMIT = 1000;
/** Rows read for one page; a page of this size is larger than the size limit. */
const PAGE_BATCH = {
    full: 100,
    compact: 300,
    csv: 600,
};
/** Characters kept free in a paged result for the fields around the records. */
const PAGE_ENVELOPE_CHARS = 1_000;
/** Characters available for the records of one page. */
const PAGE_BUDGET = MAX_TOOL_RESULT_CHARS - PAGE_ENVELOPE_CHARS;
const fetchTasksInputSchema = z.object({
    task: z.enum(TASK_TYPES).describe('Type of task to fetch'),
    dateStart: z
        .string()
        .optional()
        .describe('Start date in YYYY-MM-DD format (default: 2 months ago). Not applied when dateEnd is set, so a last-action query can look back as far as needed.'),
    dateEnd: z
        .string()
        .optional()
        .describe('End date in YYYY-MM-DD format (default: 2 months from now). For the last done task, set it to today.'),
    apiaryId: z.number().optional().describe('Filter by specific apiary ID'),
    includeDone: z
        .boolean()
        .optional()
        .default(true)
        .describe('Include completed tasks'),
    sort: z
        .enum(['newest', 'oldest'])
        .optional()
        .default('newest')
        .describe('Order by task date, then id. newest (default): latest date first. oldest: earliest date first.'),
    format: z
        .enum(RESULT_FORMATS)
        .optional()
        .describe('compact (default): flat records with ids and names of hive, apiary, type and creator. csv: the compact records as one CSV string with a header line (default in WizBee chat). full: records with the nested hive, type, apiary, creator and editor objects.'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(PAGE_MAX_LIMIT)
        .optional()
        .describe('Maximum number of records. Without limit, the server fills the page up to the result size limit.'),
    cursor: z
        .string()
        .optional()
        .describe('nextCursor of the previous page. Send the same filters and the same sort.'),
});
function encodeCursor(values) {
    return Buffer.from(JSON.stringify(values)).toString('base64url');
}
/** The values of a cursor, or an empty list for a malformed cursor. */
function readCursor(cursor) {
    try {
        const values = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
        return Array.isArray(values) ? values : [];
    }
    catch {
        return [];
    }
}
function invalidCursor() {
    return httpErrors.BadRequest('Invalid cursor. Send the nextCursor of the previous page with the same sort.');
}
/** A DATE value, or a DATETIME value as the pool returns it. */
function isDate(value) {
    return (typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/.test(value));
}
function encodeDateCursor(keyset) {
    return encodeCursor([keyset.date, keyset.id, keyset.sort]);
}
function decodeDateCursor(cursor, sort) {
    const [date, id, cursorSort] = readCursor(cursor);
    if (isDate(date) && Number.isInteger(id) && cursorSort === sort) {
        return { date, id: id, sort };
    }
    throw invalidCursor();
}
/** Nested task objects and the flat fields that replace them in compact rows. */
const COMPACT_TASK_FIELDS = {
    hive: { hive_name: 'name' },
    apiary: { apiary_name: 'name' },
    type: { type_name: 'name' },
    disease: { disease_name: 'name' },
    vet: { vet_name: 'name' },
    creator: { creator_name: 'username' },
    editor: { editor_name: 'username' },
    feed_apiary: { apiary_id: 'apiary_id', apiary_name: 'apiary_name' },
    harvest_apiary: { apiary_id: 'apiary_id', apiary_name: 'apiary_name' },
    treatment_apiary: { apiary_id: 'apiary_id', apiary_name: 'apiary_name' },
    checkup_apiary: { apiary_id: 'apiary_id', apiary_name: 'apiary_name' },
    movedate_previous_apiary: {
        previous_apiary_id: 'previous_apiary_id',
        previous_apiary_name: 'previous_apiary_name',
    },
};
/** Row with the nested objects in `fieldMap` replaced by flat fields. */
function compactRow(row, fieldMap) {
    const compact = {};
    for (const [key, value] of Object.entries(row)) {
        const fields = fieldMap[key];
        if (!fields) {
            compact[key] = value;
            continue;
        }
        const nested = (value ?? {});
        for (const [field, source] of Object.entries(fields)) {
            compact[field] = nested[source] ?? null;
        }
    }
    return compact;
}
/** Nested charge objects and the flat fields that replace them in compact rows. */
const COMPACT_CHARGE_FIELDS = {
    type: { type_name: 'name', unit: 'unit' },
    creator: { creator_name: 'username' },
    editor: { editor_name: 'username' },
    source: {
        source_task: 'task',
        source_id: 'id',
        source_hive_id: 'hive_id',
        hive_name: 'hive_name',
    },
};
/** Actor objects and the flat fields that replace them in compact rows. */
const COMPACT_ACTOR_FIELDS = {
    creator: { creator_name: 'username' },
    editor: { editor_name: 'username' },
};
function decodeWaxCursor(cursor) {
    const [list, first, second] = readCursor(cursor);
    if (list === 'lots' && Number.isInteger(first)) {
        return { list, id: first };
    }
    if (list === 'operations' && isDate(first) && Number.isInteger(second)) {
        return { list, date: first, id: second };
    }
    throw invalidCursor();
}
/** Nested movement objects and the flat fields that replace them in compact rows. */
const COMPACT_MOVEMENT_FIELDS = {
    hive: { hive_name: 'name' },
    apiary: { apiary_name: 'name' },
    creator: { creator_name: 'username' },
    editor: { editor_name: 'username' },
    movedate_previous_apiary: {
        previous_apiary_id: 'previous_apiary_id',
        previous_apiary_name: 'previous_apiary_name',
    },
};
function decodeQueenCursor(cursor) {
    const [list, date, id] = readCursor(cursor);
    if (list === 'queens' && isDate(date) && Number.isInteger(id)) {
        return { date, id: id };
    }
    throw invalidCursor();
}
function decodeApiaryCursor(cursor) {
    const [list, id] = readCursor(cursor);
    if (list === 'apiaries' && Number.isInteger(id))
        return id;
    throw invalidCursor();
}
/**
 * Task row with the nested objects replaced by flat id and name fields, and
 * the tags as a comma-separated list of names.
 */
function compactTaskRow(row) {
    const compact = compactRow(row, COMPACT_TASK_FIELDS);
    if (Array.isArray(row.tags)) {
        compact.tags = row.tags
            .map((tag) => tag.name)
            .join(', ');
    }
    return compact;
}
function csvCell(value) {
    if (value === null || value === undefined)
        return '';
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
function csvLine(values) {
    return values.map(csvCell).join(',');
}
/** Characters that a string adds to the serialized result. */
function serializedLength(text) {
    return JSON.stringify(text).length - 2;
}
/**
 * The first records that fit into `budget` characters, as records or as CSV.
 * Always keeps the first record, so every call makes progress.
 */
function fillPage(records, { csv, budget }) {
    if (!csv) {
        const items = [];
        let used = 0;
        for (const row of records) {
            const size = JSON.stringify(row).length + 1;
            if (items.length > 0 && used + size > budget)
                break;
            items.push(row);
            used += size;
        }
        return { count: items.length, data: { items } };
    }
    const columns = [...new Set(records.flatMap((row) => Object.keys(row)))];
    const lines = [csvLine(columns)];
    let used = serializedLength(`${lines[0]}\n`);
    for (const row of records) {
        const line = csvLine(columns.map((column) => row[column]));
        const size = serializedLength(`${line}\n`);
        if (lines.length > 1 && used + size > budget)
            break;
        lines.push(line);
        used += size;
    }
    return { count: lines.length - 1, data: { csv: lines.join('\n') } };
}
/**
 * One page of `rows`. The caller reads one row more than `batch`, so the
 * extra row tells whether more rows follow.
 */
function pageResult(rows, options) {
    const pageRows = rows.slice(0, options.batch);
    const page = fillPage(options.record ? pageRows.map(options.record) : pageRows, { csv: options.csv ?? false, budget: options.budget ?? PAGE_BUDGET });
    const hasMore = page.count < rows.length;
    const last = rows[page.count - 1];
    return {
        count: page.count,
        hasMore,
        nextCursor: hasMore && last ? options.cursor(last) : null,
        ...page.data,
    };
}
const RANK_NAMES = Object.fromEntries(Object.entries(ROLES).map(([name, rank]) => [rank, name]));
const WAX_OPERATION_TYPES = [
    'production',
    'purchase',
    'processing',
    'contract_processing',
    'use',
    'sale',
    'correction',
];
const WAX_CREATE_OPERATION_TYPES = [
    'production',
    'purchase',
    'processing',
    'contract_processing',
    'use',
    'sale',
];
const waxQuantitySchema = z.number().min(0.01).max(1_000_000).multipleOf(0.01);
const waxInputLineToolSchema = z.object({
    lotId: z
        .number()
        .int()
        .positive()
        .describe('Existing input lot ID from fetchWaxLedger'),
    quantityKg: waxQuantitySchema.describe('Input quantity in kg'),
});
const waxOutputLineToolSchema = z
    .object({
    lotId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Existing output lot ID; omit when creating a new lot'),
    code: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .optional()
        .describe('New lot code; generated automatically when omitted'),
    productId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Wax product ID from fetchOptions for a new lot'),
    note: z.string().trim().max(2000).nullable().optional(),
    quantityKg: waxQuantitySchema.describe('Output quantity in kg'),
})
    .refine((line) => line.lotId || line.productId, {
    message: 'Existing lotId or productId is required',
    path: ['lotId'],
});
const findHivesInputSchema = z.object({
    q: z
        .string()
        .describe('Colony / hive name/number (Volk-Nummer) or apiary name substring to search for (case-insensitive).'),
    includeInactive: z
        .boolean()
        .optional()
        .default(false)
        .describe('Include inactive colonies / hives (modus=false)'),
    includeDeleted: z
        .boolean()
        .optional()
        .default(false)
        .describe('Also return soft-deleted colonies / hives'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .optional()
        .default(50)
        .describe('Maximum number of colonies / hives to return (default 50).'),
});
const fetchWaxLedgerToolSchema = z.object({
    q: z.string().trim().optional().describe('Search text'),
    dateStart: z.iso.date().optional().describe('First operation date'),
    dateEnd: z.iso.date().optional().describe('Last operation date'),
    operationType: z
        .enum(WAX_OPERATION_TYPES)
        .optional()
        .describe('Operation type filter'),
    includeEmpty: z
        .boolean()
        .optional()
        .default(false)
        .describe('Include lots whose current stock is zero'),
    format: z
        .enum(['compact', 'full'])
        .optional()
        .default('compact')
        .describe('compact (default): operations with creator_name and editor_name. full: operations with the creator and editor objects.'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(PAGE_MAX_LIMIT)
        .optional()
        .describe('Maximum lots and operations per list. Without limit, the server fills the page up to the result size limit.'),
    cursor: z
        .string()
        .optional()
        .describe('nextCursor of lots or operations from the previous page. Returns the next page of that list only. Send the same filters.'),
});
const LIST_TAGS_DESCRIPTION = 'List the tags of the company. A tag applies to one or more record types (apiary, hive, queen, checkup, treatment, feed). Before you set tagIds on a record, call this with the record type and use only the IDs of matching tags. Never invent tag IDs; when no tag matches, write the fact in the note.';
const listTagsInputSchema = z.object({
    type: tagEntityTypeSchema
        .optional()
        .describe('Return only the tags that apply to this record type'),
    activeOnly: z
        .boolean()
        .optional()
        .default(true)
        .describe('When true, only return active tags'),
});
/** `tagIds` input of the tools that write a tagged record. */
const tagIdsToolSchema = z
    .array(z.number())
    .max(50)
    .optional()
    .describe('IDs of tags from listTags that apply to this record type. Replaces all tags of the record; [] removes all tags. Omit to keep the tags.');
const listQueensInputSchema = z.object({
    location: z
        .enum(['inHive', 'notInHive', 'noHive', 'all'])
        .optional()
        .default('inHive')
        .describe('inHive (default): current queen of each active colony / hive. notInHive: queens that are not the current queen of an active colony / hive, i.e. replaced queens, queens of inactive or deleted colonies / hives, and queens without a hive; hive and apiary fields then show the hive the queen was last assigned to. noHive: only queens without a hive, e.g. virgin or reserve queens. all: every queen.'),
    bornFrom: z.iso
        .date()
        .optional()
        .describe('Earliest queen birth date (YYYY-MM-DD), inclusive'),
    bornTo: z.iso
        .date()
        .optional()
        .describe('Latest queen birth date (YYYY-MM-DD), inclusive'),
    apiaryId: z
        .number()
        .optional()
        .describe('Only queens in colonies / hives of this apiary'),
    hiveId: z
        .number()
        .optional()
        .describe('Only queens assigned to this colony / hive'),
    raceId: z.number().optional().describe('Queen race ID from fetchOptions'),
    matingId: z.number().optional().describe('Queen mating ID from fetchOptions'),
    q: z
        .string()
        .optional()
        .describe('Search text for queen name or colony / hive name'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(PAGE_MAX_LIMIT)
        .optional()
        .describe('Maximum number of queens. Without limit, the server fills the page up to the result size limit.'),
    cursor: z
        .string()
        .optional()
        .describe('nextCursor of the previous page. Send the same filters.'),
});
const QUEEN_MOVE_NOTE = 'A queen that moves into a colony / hive replaces its current queen: that queen becomes inactive (dead or lost) on moveDate. Call listQueens with hiveId first, tell the user which queen this replaces, and ask for confirmation first.';
const CREATE_QUEEN_DESCRIPTION = `Create one queen with name, birth date, mark colour, race, mating, mother, note, URL, status and tags. With hiveId, the queen moves into that colony / hive on moveDate. ${QUEEN_MOVE_NOTE}`;
const PATCH_QUEEN_DESCRIPTION = `Update one or more queens by their queenId from listQueens: name, mark colour, birth date, race, mating, mother, note, URL, status, colony / hive and tags. Fields that you omit keep their value. active=false records the queen as dead or lost since inactiveDate; ask the user for confirmation first. active=true makes her alive again. hiveId moves an active queen to another colony / hive on moveDate; send only one queenId with hiveId. For an inactive queen, hiveId corrects the colony / hive of her last placement instead. ${QUEEN_MOVE_NOTE}`;
/** Fields of a queen that createQueen and patchQueen share. */
const queenToolFields = {
    markColour: z
        .string()
        .max(24)
        .nullable()
        .optional()
        .describe('Mark colour; null removes it'),
    date: z.iso.date().optional().describe('Birth date (YYYY-MM-DD)'),
    raceId: z
        .number()
        .nullable()
        .optional()
        .describe('Queen race ID from fetchOptions; null removes it'),
    matingId: z
        .number()
        .nullable()
        .optional()
        .describe('Queen mating ID from fetchOptions; null removes it'),
    motherId: z
        .number()
        .nullable()
        .optional()
        .describe('queenId of the mother queen from listQueens; null removes it'),
    note: z.string().max(2000).nullable().optional().describe('Note'),
    url: z.string().max(512).nullable().optional().describe('URL'),
    moveDate: z.iso
        .date()
        .optional()
        .describe('Day the queen moved into the colony / hive (YYYY-MM-DD). Without it, today. Without hiveId, it changes the day of the current move.'),
    active: z
        .boolean()
        .optional()
        .describe('false: the queen is dead or lost. true: the queen is alive.'),
    inactiveDate: z.iso
        .date()
        .optional()
        .describe('Day the queen died or was lost (YYYY-MM-DD). Use with active=false, or alone to correct the day of an inactive queen. Without it, active=false uses today.'),
    tagIds: tagIdsToolSchema,
};
const createQueenInputSchema = z.object({
    name: z.string().min(1).max(36).describe('Queen name'),
    hiveId: z
        .number()
        .optional()
        .describe('Colony / hive ID from findHives that the queen moves into'),
    ...queenToolFields,
});
const patchQueenInputSchema = z.object({
    ids: z
        .array(z.number())
        .min(1)
        .describe('queenId values from listQueens of the queens to update'),
    name: z.string().min(1).max(36).optional().describe('New queen name'),
    hiveId: z
        .number()
        .nullable()
        .optional()
        .describe('Colony / hive ID from findHives that the queen moves into; null takes the queen out of her colony / hive'),
    ...queenToolFields,
});
/** Queen fields of the tool input as fields of the queen module. */
function queenToolData(input) {
    return {
        name: input.name,
        mark_colour: input.markColour,
        date: input.date,
        race_id: input.raceId,
        mating_id: input.matingId,
        mother_id: input.motherId,
        note: input.note,
        url: input.url,
        hive_id: input.hiveId,
        move_date: input.moveDate,
        modus: input.active,
        modus_date: input.inactiveDate,
        tag_ids: input.tagIds,
    };
}
const listMovementsInputSchema = z.object({
    hiveId: z
        .number()
        .optional()
        .describe('Only movements of this colony / hive'),
    apiaryId: z.number().optional().describe('Only movements to this apiary'),
    dateStart: z.iso
        .date()
        .optional()
        .describe('First movement date in YYYY-MM-DD format (default: no limit)'),
    dateEnd: z.iso
        .date()
        .optional()
        .describe('Last movement date in YYYY-MM-DD format, inclusive (default: no limit)'),
    sort: z
        .enum(['newest', 'oldest'])
        .optional()
        .default('newest')
        .describe('Order by movement date, then id. newest (default): latest date first. oldest: earliest date first.'),
    format: z
        .enum(RESULT_FORMATS)
        .optional()
        .describe('compact (default): flat records with hive_name, apiary_name, previous_apiary_id, previous_apiary_name, creator_name and editor_name. csv: the compact records as one CSV string with a header line (default in WizBee chat). full: records with the nested hive, apiary, previous apiary, creator and editor objects.'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(PAGE_MAX_LIMIT)
        .optional()
        .describe('Maximum number of movements. Without limit, the server fills the page up to the result size limit.'),
    cursor: z
        .string()
        .optional()
        .describe('nextCursor of the previous page. Send the same filters and the same sort.'),
});
const listApiariesHivesInputSchema = z.object({
    includeInactive: z
        .boolean()
        .optional()
        .default(false)
        .describe('Include inactive apiaries'),
    q: z
        .string()
        .optional()
        .describe('Search query to filter APIARIES by name / description / note. Does NOT filter by colony / hive name or number — use the findHives tool for that.'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(PAGE_MAX_LIMIT)
        .optional()
        .describe('Maximum number of apiaries. Without limit, the server fills the page up to the result size limit.'),
    cursor: z
        .string()
        .optional()
        .describe('nextCursor of the previous page. Send the same filters.'),
});
const fetchChargesInputSchema = z.object({
    q: z
        .string()
        .optional()
        .describe('Search query to filter charges by name, type or charge number'),
    dateStart: z.iso
        .date()
        .optional()
        .describe('First charge date in YYYY-MM-DD format (default: no limit)'),
    dateEnd: z.iso
        .date()
        .optional()
        .describe('Last charge date in YYYY-MM-DD format (default: no limit)'),
    includeDeleted: z
        .boolean()
        .optional()
        .default(false)
        .describe('Also return soft-deleted charges'),
    sort: z
        .enum(['newest', 'oldest'])
        .optional()
        .default('newest')
        .describe('Order by charge date, then id. newest (default): latest date first. oldest: earliest date first.'),
    format: z
        .enum(RESULT_FORMATS)
        .optional()
        .describe('compact (default): flat records with type_name, unit, creator_name, editor_name and the source task. csv: the compact records as one CSV string with a header line (default in WizBee chat). full: records with the nested type, creator, editor and source objects.'),
    limit: z
        .number()
        .int()
        .min(1)
        .max(PAGE_MAX_LIMIT)
        .optional()
        .describe('Maximum number of charges. Without limit, the server fills the page up to the result size limit.'),
    cursor: z
        .string()
        .optional()
        .describe('nextCursor of the previous page. Send the same filters and the same sort.'),
});
const createWaxOperationToolSchema = z.object({
    date: z.iso.date().describe('Booking date'),
    type: z.enum(WAX_CREATE_OPERATION_TYPES).describe('Wax operation type'),
    counterparty: z
        .string()
        .trim()
        .max(255)
        .nullable()
        .optional()
        .describe('Supplier or processor'),
    reference: z
        .string()
        .trim()
        .max(255)
        .nullable()
        .optional()
        .describe('Document, invoice or order number'),
    url: z.string().trim().max(512).nullable().optional(),
    note: z
        .string()
        .trim()
        .max(2000)
        .nullable()
        .optional()
        .describe('Reason or explanation'),
    originTypeId: z
        .number()
        .int()
        .positive()
        .nullable()
        .optional()
        .describe('Wax origin type ID from fetchOptions; required for production'),
    hiveIds: z
        .array(z.number().int().positive())
        .max(1000)
        .default([])
        .describe('Optional source hive IDs from findHives'),
    inputs: z
        .array(waxInputLineToolSchema)
        .max(100)
        .default([])
        .describe('Consumed wax lot quantities'),
    outputs: z
        .array(waxOutputLineToolSchema)
        .max(100)
        .default([])
        .describe('Produced or purchased wax lot quantities'),
});
const reverseWaxOperationToolSchema = z.object({
    operationId: z
        .number()
        .int()
        .positive()
        .describe('Wax operation ID from fetchWaxLedger'),
});
/**
 * Create WizBee tools with injected context
 * Vercel AI SDK tools need the context at runtime, so we create them dynamically
 */
export function createWizBeeTools(db, context) {
    return wrapTools(db, context, {
        /**
         * List Apiaries and Hives Tool
         * Returns all apiaries with their associated hives for the current user
         */
        listApiariesHives: tool({
            description: 'List the apiaries and their active colonies / hives for the current user, in pages ordered by apiary id. Use this to enumerate apiaries or to resolve apiaryIds. When hasMore is true, call again with cursor set to nextCursor and the same filters. To look up a specific colony / hive by its number/name (e.g. "Volk 2402"), use findHives instead — the q parameter here does NOT search colony / hive names.',
            inputSchema: listApiariesHivesInputSchema,
            execute: async (input) => {
                const batch = Math.min(input.limit ?? PAGE_MAX_LIMIT, PAGE_BATCH.full);
                // One more row than the page can hold tells whether more rows follow.
                const list = await listApiaries(db, context.userId, {
                    deleted: false,
                    modus: input.includeInactive ? undefined : true,
                    q: input.q,
                    limit: batch + 1,
                    offset: 0,
                    details: false,
                }, {
                    afterId: input.cursor
                        ? decodeApiaryCursor(input.cursor)
                        : undefined,
                });
                const { hives, movedates } = await listApiaryHives(db, context.userId, list.results.map((apiary) => apiary.id));
                const hivesByApiary = new Map();
                for (const { apiary_id: apiaryId, ...hive } of hives) {
                    if (apiaryId === null)
                        continue;
                    const apiaryHives = hivesByApiary.get(apiaryId) ?? [];
                    apiaryHives.push(hive);
                    hivesByApiary.set(apiaryId, apiaryHives);
                }
                const apiaries = list.results.map((apiary) => ({
                    ...apiary,
                    firstMovedate: movedates.find((movedate) => movedate.apiary_id === apiary.id),
                    hives: hivesByApiary.get(apiary.id) ?? [],
                }));
                return {
                    total: list.total,
                    ...pageResult(apiaries, {
                        batch,
                        cursor: (apiary) => encodeCursor(['apiaries', apiary.id]),
                    }),
                };
            },
        }),
        /**
         * Find Hives Tool
         * Search hives by name / number (the user-visible "Volk" number) or by apiary name.
         * This is the correct tool to resolve a hive when the user mentions a hive number
         * like "Volk 2402" or "hive 1608". The q in listApiariesHives only filters apiaries.
         */
        findHives: tool({
            description: 'Find colonies / hives (Bienenvölker) by their user-visible name/number (e.g. "2402", "1608") or by the apiary name they are located in. Use this whenever the user refers to a specific colony / hive ("Volk X", "colony X", "hive X", "Stock X", "Bienenvolk X") so you can resolve the real hiveId and apiaryId. Returns matching colonies / hives with id, name, apiary_id, apiary name and tags. Prefer this over listApiariesHives for colony / hive lookups.',
            inputSchema: findHivesInputSchema,
            execute: async (input) => {
                const raw = await listHives(db, context.userId, {
                    q: input.q,
                    modus: input.includeInactive ? undefined : true,
                    limit: input.limit ?? 50,
                    offset: 0,
                    details: false,
                }, { includeDeleted: input.includeDeleted ?? false });
                const results = raw.results;
                // Return a compact, purpose-shaped payload so the model sees the IDs
                // it actually needs (hiveId + apiaryId) without 20+ unrelated fields.
                const hives = results.map((h) => ({
                    hiveId: h.id,
                    name: h.name,
                    position: h.position,
                    modus: h.modus,
                    deleted: h.deleted,
                    apiary_id: h.hive_location?.apiary_id ?? null,
                    apiary_name: h.hive_location?.apiary_name ?? null,
                    tags: (h.tags ?? []).map((tag) => ({ id: tag.id, name: tag.name })),
                }));
                return {
                    query: input.q,
                    total: typeof raw?.total === 'number' ? raw.total : hives.length,
                    returned: hives.length,
                    hives,
                };
            },
        }),
        createApiary: tool({
            description: 'Create a new apiary for the current user.',
            inputSchema: z.object({
                name: z.string().min(3).max(45).describe('Apiary name'),
                description: z.string().max(512).optional(),
                latitude: z.number().min(-90).max(90).optional(),
                longitude: z.number().min(-180).max(180).optional(),
                elevation: z.number().int().min(-500).max(9000).nullable().optional(),
                note: z.string().max(2000).optional(),
                tagIds: tagIdsToolSchema,
                url: z.string().max(512).optional(),
                modus: z.boolean().optional(),
            }),
            execute: async (input) => {
                const { tagIds, ...fields } = input;
                const result = await createApiary(db, context.userId, context.beeId, {
                    ...fields,
                    tag_ids: tagIds,
                });
                return {
                    success: true,
                    message: `Created apiary ${result.name}`,
                    ids: [result.id],
                    apiary: result,
                };
            },
        }),
        patchApiary: tool({
            description: 'Update an existing apiary by its ID.',
            inputSchema: z.object({
                id: z.number().describe('Apiary ID'),
                name: z.string().min(3).max(45).optional(),
                description: z.string().max(512).optional(),
                latitude: z.number().min(-90).max(90).optional(),
                longitude: z.number().min(-180).max(180).optional(),
                elevation: z.number().int().min(-500).max(9000).nullable().optional(),
                note: z.string().max(2000).optional(),
                tagIds: tagIdsToolSchema,
                url: z.string().max(512).optional(),
                modus: z.boolean().optional(),
            }),
            execute: async (input) => {
                const { id, tagIds, ...fields } = input;
                const updatedCount = await updateApiaries(db, context.userId, context.beeId, [id], { ...fields, tag_ids: tagIds });
                return {
                    success: true,
                    message: `Updated ${updatedCount} apiary record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                };
            },
        }),
        createHive: tool({
            description: 'Create one hive at an existing apiary. apiaryId and initialMovementDate are required because every hive must have an apiary connection and an initial movement.',
            inputSchema: z.object({
                name: z.string().min(1).max(36).trim(),
                apiaryId: z.number().describe('Initial apiary ID'),
                initialMovementDate: z
                    .string()
                    .describe('Initial movement date in YYYY-MM-DD format'),
                groupHive: z.number().int().optional().default(0),
                position: z.number().int().optional().default(0),
                note: z.string().max(2000).optional(),
                tagIds: tagIdsToolSchema,
                modus: z.boolean().optional(),
                modusDate: z.string().optional(),
                sourceId: z.number().int().optional(),
                typeId: z.number().int().optional(),
            }),
            execute: async (input) => {
                const { apiaryId, initialMovementDate, groupHive, modusDate, sourceId, typeId, tagIds, ...fields } = input;
                const ids = await createHives(db, context.userId, context.beeId, {
                    ...fields,
                    apiary_id: apiaryId,
                    tag_ids: tagIds,
                    date: initialMovementDate,
                    grouphive: groupHive ?? 0,
                    ...(modusDate !== undefined && { modus_date: modusDate }),
                    ...(sourceId !== undefined && { source_id: sourceId }),
                    ...(typeId !== undefined && { type_id: typeId }),
                    start: 0,
                    repeat: 1,
                });
                return {
                    success: true,
                    message: 'Created hive with initial movement',
                    ids,
                };
            },
        }),
        patchHive: tool({
            description: 'Update an existing hive by its ID.',
            inputSchema: z.object({
                hiveId: z.number().describe('Hive ID'),
                name: z.string().min(1).max(36).trim().optional(),
                groupHive: z.number().int().optional(),
                position: z.number().int().optional(),
                note: z.string().max(2000).optional(),
                tagIds: tagIdsToolSchema,
                modus: z.boolean().optional(),
                modusDate: z.string().optional(),
                sourceId: z.number().int().optional(),
                typeId: z.number().int().optional(),
            }),
            execute: async (input) => {
                const { hiveId, groupHive, modusDate, sourceId, typeId, tagIds, ...fields } = input;
                const data = {
                    ...fields,
                    tag_ids: tagIds,
                    ...(groupHive !== undefined && { grouphive: groupHive }),
                    ...(modusDate !== undefined && { modus_date: modusDate }),
                    ...(sourceId !== undefined && { source_id: sourceId }),
                    ...(typeId !== undefined && { type_id: typeId }),
                };
                const updatedCount = await updateHives(db, context.userId, context.beeId, { ids: [hiveId], data });
                return {
                    success: true,
                    message: `Updated ${updatedCount} hive record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                };
            },
        }),
        listMovements: tool({
            description: 'List hive movements in pages. Optionally filter by hive, apiary, or date range. Returns movement IDs needed for updates or deletion. When hasMore is true, call again with cursor set to nextCursor and the same filters.',
            inputSchema: listMovementsInputSchema,
            execute: async (input) => {
                const filters = [];
                if (input.hiveId !== undefined)
                    filters.push({ 'movedates.hive_id': input.hiveId });
                if (input.apiaryId !== undefined)
                    filters.push({ 'movedates.apiary_id': input.apiaryId });
                const format = input.format ?? (context.chat ? 'csv' : 'compact');
                const keyset = input.cursor
                    ? decodeDateCursor(input.cursor, input.sort)
                    : undefined;
                const batch = Math.min(input.limit ?? PAGE_MAX_LIMIT, PAGE_BATCH[format]);
                // One more row than the page can hold tells whether more rows follow.
                const list = await listMovedates(db, context.userId, { filters: JSON.stringify(filters), limit: batch + 1, offset: 0 }, {
                    dateFrom: input.dateStart,
                    dateTo: input.dateEnd,
                    sort: input.sort,
                    keyset,
                });
                return {
                    format,
                    sort: input.sort,
                    total: list.total,
                    ...pageResult(list.results, {
                        batch,
                        record: format === 'full'
                            ? undefined
                            : (row) => compactRow(row, COMPACT_MOVEMENT_FIELDS),
                        csv: format === 'csv',
                        // A DATETIME, so the cursor keeps the time.
                        cursor: (row) => encodeDateCursor({
                            date: String(row.date),
                            id: Number(row.id),
                            sort: input.sort,
                        }),
                    }),
                };
            },
        }),
        createMovement: tool({
            description: 'Create a movement for one hive to an existing apiary.',
            inputSchema: z.object({
                hiveId: z.number(),
                apiaryId: z.number(),
                date: z.string().describe('Movement date in YYYY-MM-DD format'),
            }),
            execute: async (input) => {
                const ids = await createMovedates(db, context.userId, context.beeId, {
                    hive_ids: [input.hiveId],
                    apiary_id: input.apiaryId,
                    date: input.date,
                });
                return {
                    success: true,
                    message: 'Created movement',
                    ids,
                };
            },
        }),
        patchMovement: tool({
            description: 'Update an existing movement date and/or destination apiary by its movement ID.',
            inputSchema: z.object({
                id: z.number().describe('Movement ID from listMovements'),
                apiaryId: z.number().optional(),
                date: z.string().optional(),
            }),
            execute: async (input) => {
                const data = {
                    ...(input.apiaryId !== undefined && { apiary_id: input.apiaryId }),
                    ...(input.date !== undefined && { date: input.date }),
                };
                const updatedCount = await updateMovedates(db, context.userId, context.beeId, { ids: [input.id], data });
                return {
                    success: true,
                    message: `Updated ${updatedCount} movement record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                };
            },
        }),
        deleteMovement: tool({
            description: 'Delete one movement by its ID. Deletion is rejected when it is the hive’s last movement.',
            inputSchema: z.object({
                id: z.number().describe('Movement ID from listMovements'),
            }),
            execute: async (input) => {
                const deletedCount = await deleteMovedates(db, context.userId, [
                    input.id,
                ]);
                return {
                    success: true,
                    message: 'Deleted movement',
                    deletedCount,
                };
            },
        }),
        /**
         * Get Apiary Weather Tool
         * Returns current weather, forecast, and GTS (Grünlandtemperatursumme) for a specific apiary
         */
        apiaryWeather: tool({
            description: 'Get the weather and forecast, and Grünlandtemperatursumme (GTS/grassland temperature sum) for a specific apiary. GTS is useful for spring vegetation development monitoring.',
            inputSchema: z.object({
                apiaryId: z.number().describe('The apiary ID to get weather for'),
                year: z
                    .number()
                    .optional()
                    .describe('Year for GTS calculation (default: current year)'),
            }),
            execute: async (input) => {
                let weatherData = null;
                try {
                    weatherData = await getApiaryWeather(db, context.userId, input.apiaryId);
                }
                catch {
                    // Weather service might fail, continue without it
                }
                let gts = null;
                try {
                    const requestedYear = input.year ?? new Date().getFullYear();
                    const previousYear = requestedYear - 1;
                    const gtsResult = await getApiaryTemperatureSum(db, context.userId, input.apiaryId, requestedYear);
                    const gtsPrevResult = await getApiaryTemperatureSum(db, context.userId, input.apiaryId, previousYear);
                    gts = {
                        currentYear: {
                            year: requestedYear,
                            totalGts: gtsResult.totalGts,
                            period: gtsResult.period,
                        },
                        previousYear: {
                            year: previousYear,
                            totalGts: gtsPrevResult.totalGts,
                            period: gtsPrevResult.period,
                        },
                        apiary: gtsResult.apiary,
                    };
                }
                catch {
                    // GTS calculation might fail, continue without it
                }
                return {
                    weatherData,
                    gts,
                };
            },
        }),
        /**
         * Get Hive Detail Tool
         * Returns a static summary for a single hive (queen, location, type, source, etc.)
         */
        getHiveDetail: tool({
            description: 'Get a detailed static summary for a single hive including queen info, location, hive type, hive source, move history, and neighbouring hives in the same apiary.',
            inputSchema: z.object({
                hiveId: z.number().describe('ID of the hive'),
            }),
            execute: async (input) => {
                return getHiveDetail(db, context.userId, input.hiveId);
            },
        }),
        /**
         * List Queens Tool
         * Returns active queens that currently sit in a hive, with birth date
         */
        listQueens: tool({
            description: 'List queens with birth date (`date`), mark colour, race, mating, status, hive, apiary and tag names. Use this for questions about queen age or birth year instead of reading the year from queen names or calling getHiveDetail per hive. By default (`location: "inHive"`) it returns the current queen of each active colony / hive. Inactive queens are included: `active: false` means the queen is recorded as dead or lost since `inactiveDate`. If the current queen of a colony / hive is inactive, the colony has no living queen recorded (queenless); do not count it as having that queen. Filter by birth date range (`bornFrom`, `bornTo`), `apiaryId`, `hiveId`, `raceId`, `matingId` (IDs from fetchOptions) and `q`. Returns pages in birth date order; when hasMore is true, call again with cursor set to nextCursor and the same filters.',
            inputSchema: listQueensInputSchema,
            execute: async (input) => {
                const filters = [];
                if (input.bornFrom || input.bornTo) {
                    filters.push({
                        'queens.date': {
                            from: input.bornFrom ?? '1900-01-01',
                            to: input.bornTo ?? '9999-12-31',
                        },
                    });
                }
                if (input.apiaryId !== undefined) {
                    filters.push({ 'hive_location.apiary_id': input.apiaryId });
                }
                if (input.hiveId !== undefined) {
                    filters.push({ 'queens.hive_id': input.hiveId });
                }
                if (input.location === 'noHive') {
                    filters.push({ 'queens.hive_id': 'empty' });
                }
                if (input.raceId !== undefined) {
                    filters.push({ 'queens.race_id': input.raceId });
                }
                if (input.matingId !== undefined) {
                    filters.push({ 'queens.mating_id': input.matingId });
                }
                const location = input.location ?? 'inHive';
                const batch = Math.min(input.limit ?? PAGE_MAX_LIMIT, PAGE_BATCH.compact);
                // One more row than the page can hold tells whether more rows follow.
                const raw = await listQueens(db, context.userId, {
                    deleted: false,
                    details: true,
                    latest: location === 'inHive'
                        ? true
                        : location === 'notInHive'
                            ? false
                            : undefined,
                    q: input.q,
                    filters: JSON.stringify(filters),
                    limit: batch + 1,
                    offset: 0,
                }, {
                    birthOrder: true,
                    keyset: input.cursor ? decodeQueenCursor(input.cursor) : undefined,
                });
                const queens = raw.results.map((q) => {
                    // The module return type omits the detail projections.
                    const { race, mating } = optionNames(q);
                    return {
                        queenId: q.id,
                        name: q.name,
                        // The pool uses dateStrings, so dates are YYYY-MM-DD at runtime.
                        date: q.date,
                        markColour: q.mark_colour,
                        race,
                        mating,
                        active: q.modus,
                        inactiveDate: q.modus ? null : q.modus_date,
                        hiveId: q.hive_location?.hive_id ?? null,
                        hiveName: q.hive_location?.hive_name ?? null,
                        apiaryId: q.hive_location?.apiary_id ?? null,
                        apiaryName: q.hive_location?.apiary_name ?? null,
                        // Comma-separated tag names, as in fetchTasks.
                        tags: (q.tags ?? []).map((tag) => tag.name).join(', '),
                    };
                });
                return {
                    total: raw.total,
                    ...pageResult(queens, {
                        batch,
                        cursor: (queen) => encodeCursor([
                            'queens',
                            String(queen.date).slice(0, 10),
                            queen.queenId,
                        ]),
                    }),
                };
            },
        }),
        createQueen: tool({
            description: CREATE_QUEEN_DESCRIPTION,
            inputSchema: createQueenInputSchema,
            execute: async (input) => {
                const ids = await createQueens(db, context.userId, context.beeId, {
                    ...queenToolData(input),
                    name: input.name,
                });
                return {
                    success: true,
                    message: `Created queen ${input.name}`,
                    ids,
                };
            },
        }),
        patchQueen: tool({
            description: PATCH_QUEEN_DESCRIPTION,
            inputSchema: patchQueenInputSchema,
            execute: async (input) => {
                const updatedCount = await updateQueens(db, context.userId, context.beeId, { ids: input.ids, data: queenToolData(input) });
                return {
                    success: true,
                    message: `Updated ${updatedCount} queen record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                };
            },
        }),
        /**
         * Get Hive Tasks Tool
         * Returns all tasks (feed, harvest, treatment, checkup, movedate, todo) for a hive in a given year
         */
        getHiveTasks: tool({
            description: 'Get all tasks (feed, harvest, treatment, checkup, movedate, todo) for a specific hive or apiary for a given year, as flat records with ids and names. For an apiary with many hives, call it per hive or use fetchTasks with apiaryId.',
            inputSchema: z.object({
                id: z.number().describe('ID of the hive (or apiary when apiary=true)'),
                year: z
                    .number()
                    .optional()
                    .describe('Year to fetch tasks for (defaults to current year)'),
                apiary: z
                    .boolean()
                    .optional()
                    .default(false)
                    .describe('When true, fetch tasks for all hives in the apiary with the given ID'),
            }),
            execute: async (input) => {
                const tasks = await getHiveTasks(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, input.id, input.year ?? new Date().getFullYear(), input.apiary ?? false);
                return Object.fromEntries(Object.entries(tasks).map(([kind, rows]) => [
                    kind,
                    rows.map(compactTaskRow),
                ]));
            },
        }),
        listCompanyUsers: tool({
            description: 'List the members of the current company with bee_id, username, email, rank and last visit. Use it to resolve bee_id and edit_id in task records.',
            inputSchema: z.object({}),
            execute: async () => {
                const members = await listCompanyUsers(db, context.userId, context.beeId, context.rank);
                return members.map((member) => ({
                    bee_id: member.bee_id,
                    username: member.user.username,
                    email: member.user.email,
                    rank: RANK_NAMES[member.rank ?? 0] ?? null,
                    last_visit: member.user.last_visit,
                    company_id: member.company.id,
                    company_name: member.company.name,
                }));
            },
        }),
        /**
         * Fetch Options Tool
         * Retrieves all available option/lookup lists at once (hive types, feed types, etc.)
         */
        fetchOptions: tool({
            description: 'Fetch all available option/lookup lists at once (charge types, hive sources, hive types, feed types, harvest types, checkup types, queen matings, queen races, treatment diseases, treatment types, treatment vets, wax products, wax origin types). Use this to know which options are available when creating or updating records.',
            inputSchema: z.object({
                activeOnly: z
                    .boolean()
                    .optional()
                    .default(true)
                    .describe('When true, only return active (modus=true) options'),
            }),
            execute: async (input) => {
                const results = await Promise.all(optionTables.map(async (table) => {
                    const data = await listOptions(db, table, context.userId, {
                        modus: input.activeOnly ? true : undefined,
                    });
                    return [table, data];
                }));
                return Object.fromEntries(results);
            },
        }),
        listTags: tool({
            description: LIST_TAGS_DESCRIPTION,
            inputSchema: listTagsInputSchema,
            execute: async (input) => {
                const tags = await listTags(db, context.userId, {
                    type: input.type,
                    modus: input.activeOnly ? true : undefined,
                });
                return {
                    tags: tags.map((tag) => ({
                        id: tag.id,
                        name: tag.name,
                        types: tag.types,
                        active: tag.modus,
                    })),
                };
            },
        }),
        /**
         * Fetch Tasks Tool
         * Retrieves tasks (feeds, treatments, harvests, checkups, todos) within a date range
         */
        fetchTasks: tool({
            description: 'Fetch individual task records (feed, treatment, harvest, checkup, todo) within a date range, in pages. Useful for viewing specific upcoming/recent activities. IMPORTANT: for multi-year summaries or "what did I do last N years" style questions, prefer the statistics tools (getHarvestStatistics, getFeedStatistics, getTreatmentStatistics, getHiveStatistics) which return aggregates in a fraction of the tokens. Only fetch raw tasks when the user needs concrete records. When hasMore is true, call again with cursor set to nextCursor and the same filters to get the next page. For the last action, call each task type with sort newest, limit 1 and dateEnd today.',
            inputSchema: fetchTasksInputSchema,
            execute: async (input) => {
                const defaults = getDefaultDateRange();
                // When only dateEnd is set (last-action queries with dateEnd today),
                // do not clamp the start to the default 2-month window.
                const startDate = input.dateStart ??
                    (input.dateEnd ? UNBOUNDED_START : defaults.dateStart);
                const endDate = input.dateEnd ?? defaults.dateEnd;
                const filterArray = [
                    { date: { from: startDate, to: endDate } },
                ];
                if (input.apiaryId && input.task !== 'todo') {
                    filterArray.push({
                        [`${input.task}_apiary.apiary_id`]: input.apiaryId,
                    });
                }
                const filters = JSON.stringify(filterArray);
                const format = input.format ?? (context.chat ? 'csv' : 'compact');
                const keyset = input.cursor
                    ? decodeDateCursor(input.cursor, input.sort)
                    : undefined;
                const direction = input.sort === 'newest' ? 'desc' : 'asc';
                const batch = Math.min(input.limit ?? PAGE_MAX_LIMIT, PAGE_BATCH[format]);
                // One more row than the page can hold tells whether more rows follow.
                const query = {
                    limit: batch + 1,
                    offset: 0,
                    order: ['date', 'id'],
                    direction: [direction, direction],
                    ...(input.apiaryId &&
                        input.task === 'todo' && { apiary_id: input.apiaryId }),
                    filters,
                    done: input.includeDone ? undefined : false,
                    deleted: false,
                };
                let list;
                if (input.task === 'todo') {
                    list = await listTodos(db, {
                        companyId: context.userId,
                        beeId: context.beeId,
                        isLlm: true,
                    }, query, keyset);
                }
                else if (input.task === 'feed') {
                    list = await listFeeds(db, context.userId, query, keyset);
                }
                else if (input.task === 'harvest') {
                    list = await listHarvests(db, context.userId, query, keyset);
                }
                else if (input.task === 'treatment') {
                    list = await listTreatments(db, context.userId, query, keyset);
                }
                else {
                    list = await listCheckups(db, context.userId, query, keyset);
                }
                return {
                    task: input.task,
                    format,
                    sort: input.sort,
                    dateRange: { start: startDate, end: endDate },
                    total: list.total,
                    ...pageResult(list.results, {
                        batch,
                        record: format === 'full' ? undefined : compactTaskRow,
                        csv: format === 'csv',
                        cursor: (row) => encodeDateCursor({
                            date: String(row.date).slice(0, 10),
                            id: Number(row.id),
                            sort: input.sort,
                        }),
                    }),
                };
            },
        }),
        /**
         * Create Task Tool
         * Creates a new feed, harvest, treatment, or checkup for one or more hives
         */
        // ── Feed ────────────────────────────────────────────────────────────────
        createFeed: tool({
            description: 'Create a new feed record for one or more hives.',
            inputSchema: z.object({
                hiveIds: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the hives to create the feed for'),
                date: z.string().describe('Date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('End date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('Feed type ID'),
                amount: z
                    .number()
                    .optional()
                    .describe('Feed quantity per hive. Each hive in hiveIds gets this amount.'),
                note: z.string().max(2000).optional().describe('Optional notes'),
                tagIds: tagIdsToolSchema,
                done: z.boolean().optional().describe('Whether the feed is completed'),
            }),
            execute: async (input) => {
                const { hiveIds, typeId, tagIds, ...rest } = input;
                const result = await createFeeds(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ...rest,
                    hive_ids: hiveIds,
                    tag_ids: tagIds,
                    ...(typeId !== undefined && { type_id: typeId }),
                    repeat: 0,
                    interval: 0,
                });
                const createdCount = Array.isArray(result) ? result.length : 1;
                return {
                    success: true,
                    message: `Created ${createdCount} feed record${createdCount !== 1 ? 's' : ''}`,
                    ids: Array.isArray(result) ? result : [result],
                    ...(await summarizeTaskAmounts(db, context.userId, 'feeds', Array.isArray(result) ? result : [result])),
                    stockBookings: await summarizeTaskStock(db, context.userId, 'feeds', Array.isArray(result) ? result : [result]),
                };
            },
        }),
        patchFeed: tool({
            description: 'Update one or more existing feed records by their IDs.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the feed records to update'),
                date: z.string().optional().describe('New date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('New end date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('New feed type ID'),
                amount: z.number().optional().describe('New feed quantity per hive'),
                note: z.string().max(2000).optional().describe('New notes'),
                tagIds: tagIdsToolSchema,
                done: z.boolean().optional().describe('Mark as done or undone'),
            }),
            execute: async (input) => {
                const { ids, typeId, tagIds, ...fields } = input;
                const updatedCount = await updateFeeds(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ids,
                    data: {
                        ...fields,
                        tag_ids: tagIds,
                        ...(typeId !== undefined && { type_id: typeId }),
                    },
                });
                return {
                    success: true,
                    message: `Updated ${updatedCount} feed record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                    ...(await summarizeTaskAmounts(db, context.userId, 'feeds', ids)),
                    stockBookings: await summarizeTaskStock(db, context.userId, 'feeds', ids),
                };
            },
        }),
        softDeleteFeed: tool({
            description: 'Soft-delete one or more feed records by their IDs. Records are marked as deleted but not permanently removed.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the feed records to soft-delete'),
            }),
            execute: async (input) => {
                await deleteTasks(db, 'feeds', { companyId: context.userId, beeId: context.beeId, isLlm: true }, input.ids, { hard: false, restore: false });
                return {
                    success: true,
                    message: `Soft-deleted ${input.ids.length} feed record${input.ids.length !== 1 ? 's' : ''}`,
                    deletedCount: input.ids.length,
                };
            },
        }),
        // ── Harvest ─────────────────────────────────────────────────────────────
        createHarvest: tool({
            description: 'Create a new harvest record for one or more hives.',
            inputSchema: z.object({
                hiveIds: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the hives to create the harvest for'),
                date: z.string().describe('Date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('End date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('Harvest type ID'),
                amount: z
                    .number()
                    .optional()
                    .describe('Harvest weight/quantity per hive. Each hive in hiveIds gets this amount.'),
                water: z.number().optional().describe('Water content'),
                frames: z.number().optional().describe('Number of frames harvested'),
                charge: z
                    .string()
                    .max(24)
                    .optional()
                    .describe('Charge/batch reference'),
                note: z.string().max(2000).optional().describe('Optional notes'),
                done: z
                    .boolean()
                    .optional()
                    .describe('Whether the harvest is completed'),
            }),
            execute: async (input) => {
                const { hiveIds, typeId, ...rest } = input;
                const result = await createHarvests(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ...rest,
                    hive_ids: hiveIds,
                    ...(typeId !== undefined && { type_id: typeId }),
                    repeat: 0,
                    interval: 0,
                });
                const createdCount = Array.isArray(result) ? result.length : 1;
                return {
                    success: true,
                    message: `Created ${createdCount} harvest record${createdCount !== 1 ? 's' : ''}`,
                    ids: Array.isArray(result) ? result : [result],
                    ...(await summarizeTaskAmounts(db, context.userId, 'harvests', Array.isArray(result) ? result : [result])),
                    stockBookings: await summarizeTaskStock(db, context.userId, 'harvests', Array.isArray(result) ? result : [result]),
                };
            },
        }),
        patchHarvest: tool({
            description: 'Update one or more existing harvest records by their IDs.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the harvest records to update'),
                date: z.string().optional().describe('New date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('New end date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('New harvest type ID'),
                amount: z
                    .number()
                    .optional()
                    .describe('New harvest weight/quantity per hive'),
                water: z.number().optional().describe('New water content'),
                frames: z.number().optional().describe('New number of frames'),
                charge: z
                    .string()
                    .max(24)
                    .optional()
                    .describe('New charge/batch reference'),
                note: z.string().max(2000).optional().describe('New notes'),
                done: z.boolean().optional().describe('Mark as done or undone'),
            }),
            execute: async (input) => {
                const { ids, typeId, ...fields } = input;
                const updatedCount = await updateHarvests(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ids,
                    data: {
                        ...fields,
                        ...(typeId !== undefined && { type_id: typeId }),
                    },
                });
                return {
                    success: true,
                    message: `Updated ${updatedCount} harvest record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                    ...(await summarizeTaskAmounts(db, context.userId, 'harvests', ids)),
                    stockBookings: await summarizeTaskStock(db, context.userId, 'harvests', ids),
                };
            },
        }),
        softDeleteHarvest: tool({
            description: 'Soft-delete one or more harvest records by their IDs. Records are marked as deleted but not permanently removed.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the harvest records to soft-delete'),
            }),
            execute: async (input) => {
                await deleteTasks(db, 'harvests', { companyId: context.userId, beeId: context.beeId, isLlm: true }, input.ids, { hard: false, restore: false });
                return {
                    success: true,
                    message: `Soft-deleted ${input.ids.length} harvest record${input.ids.length !== 1 ? 's' : ''}`,
                    deletedCount: input.ids.length,
                };
            },
        }),
        // ── Treatment ────────────────────────────────────────────────────────────
        createTreatment: tool({
            description: 'Create a new treatment record for one or more hives.',
            inputSchema: z.object({
                hiveIds: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the hives to create the treatment for'),
                date: z.string().describe('Date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('End date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('Treatment type ID'),
                diseaseId: z.number().optional().describe('Disease ID'),
                vetId: z.number().optional().describe('Vet ID'),
                amount: z
                    .number()
                    .optional()
                    .describe('Treatment dose/amount per hive. Each hive in hiveIds gets this amount.'),
                wait: z.number().optional().describe('Waiting period in days'),
                temperature: z
                    .number()
                    .optional()
                    .describe('Temperature during treatment'),
                note: z.string().max(2000).optional().describe('Optional notes'),
                tagIds: tagIdsToolSchema,
                done: z
                    .boolean()
                    .optional()
                    .describe('Whether the treatment is completed'),
            }),
            execute: async (input) => {
                const { hiveIds, typeId, diseaseId, vetId, tagIds, ...rest } = input;
                const result = await createTreatments(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ...rest,
                    hive_ids: hiveIds,
                    tag_ids: tagIds,
                    ...(typeId !== undefined && { type_id: typeId }),
                    ...(diseaseId !== undefined && { disease_id: diseaseId }),
                    ...(vetId !== undefined && { vet_id: vetId }),
                    repeat: 0,
                    interval: 0,
                });
                const createdCount = Array.isArray(result) ? result.length : 1;
                return {
                    success: true,
                    message: `Created ${createdCount} treatment record${createdCount !== 1 ? 's' : ''}`,
                    ids: Array.isArray(result) ? result : [result],
                    ...(await summarizeTaskAmounts(db, context.userId, 'treatments', Array.isArray(result) ? result : [result])),
                    stockBookings: await summarizeTaskStock(db, context.userId, 'treatments', Array.isArray(result) ? result : [result]),
                };
            },
        }),
        patchTreatment: tool({
            description: 'Update one or more existing treatment records by their IDs.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the treatment records to update'),
                date: z.string().optional().describe('New date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('New end date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('New treatment type ID'),
                diseaseId: z.number().optional().describe('New disease ID'),
                vetId: z.number().optional().describe('New vet ID'),
                amount: z.number().optional().describe('New dose/amount per hive'),
                wait: z.number().optional().describe('New waiting period in days'),
                temperature: z.number().optional().describe('New temperature'),
                note: z.string().max(2000).optional().describe('New notes'),
                tagIds: tagIdsToolSchema,
                done: z.boolean().optional().describe('Mark as done or undone'),
            }),
            execute: async (input) => {
                const { ids, typeId, diseaseId, vetId, tagIds, ...fields } = input;
                const updatedCount = await updateTreatments(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ids,
                    data: {
                        ...fields,
                        tag_ids: tagIds,
                        ...(typeId !== undefined && { type_id: typeId }),
                        ...(diseaseId !== undefined && { disease_id: diseaseId }),
                        ...(vetId !== undefined && { vet_id: vetId }),
                    },
                });
                return {
                    success: true,
                    message: `Updated ${updatedCount} treatment record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                    ...(await summarizeTaskAmounts(db, context.userId, 'treatments', ids)),
                    stockBookings: await summarizeTaskStock(db, context.userId, 'treatments', ids),
                };
            },
        }),
        softDeleteTreatment: tool({
            description: 'Soft-delete one or more treatment records by their IDs. Records are marked as deleted but not permanently removed.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the treatment records to soft-delete'),
            }),
            execute: async (input) => {
                await deleteTasks(db, 'treatments', { companyId: context.userId, beeId: context.beeId, isLlm: true }, input.ids, { hard: false, restore: false });
                return {
                    success: true,
                    message: `Soft-deleted ${input.ids.length} treatment record${input.ids.length !== 1 ? 's' : ''}`,
                    deletedCount: input.ids.length,
                };
            },
        }),
        // ── Checkup ──────────────────────────────────────────────────────────────
        createCheckup: tool({
            description: 'Create a new checkup/inspection record for one or more hives.',
            inputSchema: z.object({
                hiveIds: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the hives to create the checkup for'),
                date: z.string().describe('Date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('End date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('Checkup type ID'),
                note: z.string().max(2000).optional().describe('Optional notes'),
                tagIds: tagIdsToolSchema,
                done: z
                    .boolean()
                    .optional()
                    .describe('Whether the checkup is completed'),
                queen: z.boolean().optional().describe('Queen present'),
                queencells: z.boolean().optional().describe('Queen cells present'),
                eggs: z.boolean().optional().describe('Eggs present'),
                cappedBrood: z.boolean().optional().describe('Capped brood present'),
                brood: z.number().optional().describe('Brood rating'),
                pollen: z.number().optional().describe('Pollen rating'),
                comb: z.number().optional().describe('Comb rating'),
                temper: z.number().optional().describe('Temper rating'),
                calmComb: z.number().optional().describe('Calm on comb rating'),
                swarm: z.number().optional().describe('Swarm tendency rating'),
                colonyStrength: z
                    .number()
                    .optional()
                    .describe('Colony strength rating'),
                springDevelopment: z
                    .number()
                    .optional()
                    .describe('Spring development rating'),
                varroa: z.number().optional().describe('Varroa count'),
                strong: z.number().optional().describe('Colony strength'),
                temperature: z.number().optional().describe('Temperature'),
                weight: z.number().optional().describe('Hive weight'),
                broodframes: z.number().optional().describe('Number of brood frames'),
                honeyframes: z.number().optional().describe('Number of honey frames'),
                foundation: z
                    .number()
                    .optional()
                    .describe('Number of foundation frames'),
                emptyframes: z.number().optional().describe('Number of empty frames'),
            }),
            execute: async (input) => {
                const { hiveIds, typeId, cappedBrood, calmComb, colonyStrength, springDevelopment, tagIds, ...rest } = input;
                const result = await createCheckups(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ...rest,
                    hive_ids: hiveIds,
                    tag_ids: tagIds,
                    ...(typeId !== undefined && { type_id: typeId }),
                    ...(cappedBrood !== undefined && { capped_brood: cappedBrood }),
                    ...(calmComb !== undefined && { calm_comb: calmComb }),
                    ...(colonyStrength !== undefined && {
                        colony_strength: colonyStrength,
                    }),
                    ...(springDevelopment !== undefined && {
                        spring_development: springDevelopment,
                    }),
                    repeat: 0,
                    interval: 0,
                });
                const createdCount = Array.isArray(result) ? result.length : 1;
                return {
                    success: true,
                    message: `Created ${createdCount} checkup record${createdCount !== 1 ? 's' : ''}`,
                    ids: Array.isArray(result) ? result : [result],
                    stockBookings: await summarizeTaskStock(db, context.userId, 'checkups', Array.isArray(result) ? result : [result]),
                };
            },
        }),
        patchCheckup: tool({
            description: 'Update one or more existing checkup/inspection records by their IDs.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the checkup records to update'),
                date: z.string().optional().describe('New date in YYYY-MM-DD format'),
                enddate: z
                    .string()
                    .optional()
                    .describe('New end date in YYYY-MM-DD format'),
                typeId: z.number().optional().describe('New checkup type ID'),
                note: z.string().max(2000).optional().describe('New notes'),
                tagIds: tagIdsToolSchema,
                done: z.boolean().optional().describe('Mark as done or undone'),
                queen: z.boolean().optional().describe('Queen present'),
                queencells: z.boolean().optional().describe('Queen cells present'),
                eggs: z.boolean().optional().describe('Eggs present'),
                cappedBrood: z.boolean().optional().describe('Capped brood present'),
                brood: z.number().optional().describe('Brood rating'),
                pollen: z.number().optional().describe('Pollen rating'),
                comb: z.number().optional().describe('Comb rating'),
                temper: z.number().optional().describe('Temper rating'),
                calmComb: z.number().optional().describe('Calm on comb rating'),
                swarm: z.number().optional().describe('Swarm tendency rating'),
                colonyStrength: z
                    .number()
                    .optional()
                    .describe('Colony strength rating'),
                springDevelopment: z
                    .number()
                    .optional()
                    .describe('Spring development rating'),
                varroa: z.number().optional().describe('Varroa count'),
                strong: z.number().optional().describe('Colony strength'),
                temperature: z.number().optional().describe('Temperature'),
                weight: z.number().optional().describe('Hive weight'),
                broodframes: z.number().optional().describe('Number of brood frames'),
                honeyframes: z.number().optional().describe('Number of honey frames'),
                foundation: z
                    .number()
                    .optional()
                    .describe('Number of foundation frames'),
                emptyframes: z.number().optional().describe('Number of empty frames'),
            }),
            execute: async (input) => {
                const { ids, typeId, cappedBrood, calmComb, colonyStrength, springDevelopment, tagIds, ...fields } = input;
                const updatedCount = await updateCheckups(db, { companyId: context.userId, beeId: context.beeId, isLlm: true }, {
                    ids,
                    data: {
                        ...fields,
                        tag_ids: tagIds,
                        ...(typeId !== undefined && { type_id: typeId }),
                        ...(cappedBrood !== undefined && { capped_brood: cappedBrood }),
                        ...(calmComb !== undefined && { calm_comb: calmComb }),
                        ...(colonyStrength !== undefined && {
                            colony_strength: colonyStrength,
                        }),
                        ...(springDevelopment !== undefined && {
                            spring_development: springDevelopment,
                        }),
                    },
                });
                return {
                    success: true,
                    message: `Updated ${updatedCount} checkup record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                    stockBookings: await summarizeTaskStock(db, context.userId, 'checkups', ids),
                };
            },
        }),
        softDeleteCheckup: tool({
            description: 'Soft-delete one or more checkup/inspection records by their IDs. Records are marked as deleted but not permanently removed.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the checkup records to soft-delete'),
            }),
            execute: async (input) => {
                await deleteTasks(db, 'checkups', { companyId: context.userId, beeId: context.beeId, isLlm: true }, input.ids, { hard: false, restore: false });
                return {
                    success: true,
                    message: `Soft-deleted ${input.ids.length} checkup record${input.ids.length !== 1 ? 's' : ''}`,
                    deletedCount: input.ids.length,
                };
            },
        }),
        /**
         * Create Todo Tool
         * Creates a new todo item for the user
         */
        createTodo: tool({
            description: 'Create a new todo/reminder for the beekeeper. Use this to help users schedule tasks like inspections, treatments, or other reminders.',
            inputSchema: z.object({
                name: z
                    .string()
                    .min(1)
                    .max(48)
                    .describe('Short title for the todo (max 48 characters)'),
                date: z.string().describe('Date for the todo in YYYY-MM-DD format'),
                note: z
                    .string()
                    .max(2000)
                    .optional()
                    .describe('Optional longer description or notes'),
                apiaryId: z
                    .number()
                    .optional()
                    .describe('Optional apiary to associate with this todo'),
            }),
            execute: async (input) => {
                const result = await createTodos(db, {
                    companyId: context.userId,
                    beeId: context.beeId,
                    isLlm: true,
                }, {
                    name: input.name,
                    date: input.date,
                    note: input.note,
                    apiary_id: input.apiaryId,
                    repeat: 0,
                    interval: 0,
                    done: false,
                });
                const createdCount = Array.isArray(result) ? result.length : 1;
                return {
                    success: true,
                    message: `Created ${createdCount} todo${createdCount > 1 ? 's' : ''}`,
                    ids: Array.isArray(result) ? result : [result],
                };
            },
        }),
        /**
         * Patch Todo Tool
         * Updates one or more existing todos by their IDs
         */
        patchTodo: tool({
            description: 'Update one or more existing todos/reminders by their IDs. Use this to reschedule, rename, mark as done, or change the apiary of a todo.',
            inputSchema: z.object({
                ids: z.array(z.number()).min(1).describe('IDs of the todos to update'),
                name: z
                    .string()
                    .min(1)
                    .max(48)
                    .optional()
                    .describe('New title for the todo (max 48 characters)'),
                date: z.string().optional().describe('New date in YYYY-MM-DD format'),
                note: z
                    .string()
                    .max(2000)
                    .optional()
                    .describe('New notes or description'),
                done: z
                    .boolean()
                    .optional()
                    .describe('Mark as done (true) or undone (false)'),
                apiaryId: z
                    .number()
                    .optional()
                    .describe('New apiary to associate with this todo'),
            }),
            execute: async (input) => {
                const { ids, apiaryId, ...rest } = input;
                const updatedCount = await updateTodos(db, {
                    companyId: context.userId,
                    beeId: context.beeId,
                    isLlm: true,
                }, {
                    ids,
                    data: {
                        ...rest,
                        ...(apiaryId !== undefined && { apiary_id: apiaryId }),
                    },
                });
                return {
                    success: true,
                    message: `Updated ${updatedCount} todo${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                };
            },
        }),
        /**
         * Batch Delete Todo Tool
         * Deletes one or more todos by their IDs
         */
        batchDeleteTodo: tool({
            description: 'Delete one or more todos/reminders by their IDs. Use this when the user wants to remove tasks that are no longer needed.',
            inputSchema: z.object({
                ids: z.array(z.number()).min(1).describe('IDs of the todos to delete'),
            }),
            execute: async (input) => {
                const deletedCount = await deleteTodos(db, {
                    companyId: context.userId,
                    beeId: context.beeId,
                    isLlm: true,
                }, { ids: input.ids });
                return {
                    success: true,
                    message: `Deleted ${deletedCount} todo${deletedCount !== 1 ? 's' : ''}`,
                    deletedCount,
                };
            },
        }),
        /**
         * Fetch Charges Tool
         * Retrieves charges (stock entries for goods like sugar, treatments, jars etc.)
         */
        fetchCharges: tool({
            description: 'Fetch charges: the stock movements of the warehouse (German: Lager, Lagerbuchungen) for stock items like sugar, treatments, honey jars etc., in pages. Every page also has stockSummary with the current stock levels (Lagerbestand) per stock item. Charge types are the stock items (Lagerartikel). When hasMore is true, call again with cursor set to nextCursor and the same filters.',
            inputSchema: fetchChargesInputSchema,
            execute: async (input) => {
                const format = input.format ?? (context.chat ? 'csv' : 'compact');
                const keyset = input.cursor
                    ? decodeDateCursor(input.cursor, input.sort)
                    : undefined;
                const batch = Math.min(input.limit ?? PAGE_MAX_LIMIT, PAGE_BATCH[format]);
                const [list, stock] = await Promise.all([
                    // One more row than the page can hold tells whether more rows follow.
                    listCharges(db, context.userId, { limit: batch + 1, offset: 0, q: input.q }, {
                        includeDeleted: input.includeDeleted,
                        dateFrom: input.dateStart,
                        dateTo: input.dateEnd,
                        sort: input.sort,
                        keyset,
                    }),
                    listChargeStock(db, context.userId, { limit: 1000, offset: 0 }),
                ]);
                const stockSummary = {
                    count: stock.results.length,
                    items: stock.results,
                };
                return {
                    format,
                    sort: input.sort,
                    total: list.total,
                    ...pageResult(list.results, {
                        batch,
                        record: format === 'full'
                            ? undefined
                            : (row) => compactRow(row, COMPACT_CHARGE_FIELDS),
                        csv: format === 'csv',
                        budget: PAGE_BUDGET - JSON.stringify(stockSummary).length,
                        cursor: (row) => encodeDateCursor({
                            date: row.date.slice(0, 10),
                            id: Number(row.id),
                            sort: input.sort,
                        }),
                    }),
                    stockSummary,
                };
            },
        }),
        createCharge: tool({
            description: 'Create a new charge: a stock movement in the warehouse (German: Lagerbuchung) for a stock item (e.g. sugar, hive supplies, honey jars). Use this to record incoming or outgoing stock or inventory items.',
            inputSchema: z.object({
                date: z.string().describe('Date of the charge in YYYY-MM-DD format'),
                amount: z.number().optional().describe('Quantity/amount'),
                price: z.number().optional().describe('Price per unit'),
                typeId: z
                    .number()
                    .optional()
                    .describe('Charge type ID (from fetchOptions charge_types)'),
                charge: z
                    .string()
                    .max(24)
                    .optional()
                    .describe('Charge/batch number or reference or invoice number'),
                bestbefore: z
                    .string()
                    .default(new Date().toISOString().split('T')[0])
                    .describe('Best-before date in YYYY-MM-DD format'),
                kind: z
                    .enum(['in', 'out'])
                    .describe('Whether this is an incoming stock (in) or outgoing usage/sale (out)'),
                name: z
                    .string()
                    .max(100)
                    .optional()
                    .describe('Optional descriptive name like the supplier, product name, or item description'),
                note: z.string().max(2000).optional().describe('Optional notes'),
                url: z.string().max(512).optional().describe('Optional URL reference'),
            }),
            execute: async (input) => {
                const { typeId, ...rest } = input;
                const result = await createCharge(db, context.userId, context.beeId, { ...rest, ...(typeId !== undefined && { type_id: typeId }) }, true);
                const createdCount = Array.isArray(result) ? result.length : 1;
                return {
                    success: true,
                    message: `Created ${createdCount} charge record${createdCount !== 1 ? 's' : ''}`,
                    ids: Array.isArray(result) ? result : [result],
                };
            },
        }),
        patchCharge: tool({
            description: 'Update one or more existing charges (stock movements, German: Lagerbuchungen) by their IDs.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the charge records to update'),
                name: z.string().min(1).max(100).optional().describe('New name'),
                date: z.string().optional().describe('New date in YYYY-MM-DD format'),
                amount: z.number().optional().describe('New quantity/amount'),
                price: z.number().optional().describe('New price per unit'),
                typeId: z.number().optional().describe('New charge type ID'),
                charge: z
                    .string()
                    .max(24)
                    .optional()
                    .describe('New charge/batch reference'),
                bestbefore: z
                    .string()
                    .optional()
                    .describe('New best-before date in YYYY-MM-DD format'),
                kind: z.enum(['in', 'out']).optional().describe('New stock direction'),
                note: z.string().max(2000).optional().describe('New notes'),
                url: z.string().max(512).optional().describe('New URL reference'),
            }),
            execute: async (input) => {
                const { ids, typeId, ...fields } = input;
                const updatedCount = await updateCharges(db, context.userId, context.beeId, {
                    ids,
                    data: {
                        ...fields,
                        ...(typeId !== undefined && { type_id: typeId }),
                    },
                }, true);
                return {
                    success: true,
                    message: `Updated ${updatedCount} charge record${updatedCount !== 1 ? 's' : ''}`,
                    updatedCount,
                };
            },
        }),
        softDeleteCharge: tool({
            description: 'Soft-delete one or more charges (stock movements, German: Lagerbuchungen) by their IDs. Records are marked as deleted but not permanently removed.',
            inputSchema: z.object({
                ids: z
                    .array(z.number())
                    .min(1)
                    .describe('IDs of the charge records to soft-delete'),
            }),
            execute: async (input) => {
                await deleteCharges(db, context.userId, context.beeId, input.ids, false, false);
                return {
                    success: true,
                    message: `Soft-deleted ${input.ids.length} charge record${input.ids.length !== 1 ? 's' : ''}`,
                    deletedCount: input.ids.length,
                };
            },
        }),
        /**
         * Fetch Wax Ledger Tool
         * Returns wax lots, stock summaries and operations
         */
        fetchWaxLedger: tool({
            description: 'Fetch the separate wax ledger: wax lots with current stock, a product summary over all matching lots, and wax operations, in pages. Empty lots are hidden by default. Lots and operations each have hasMore and nextCursor; call again with cursor set to that nextCursor and the same filters to get the next page of that list. Use returned lot IDs for later processing, use or sale operations.',
            inputSchema: fetchWaxLedgerToolSchema,
            execute: async (input) => {
                const cursor = input.cursor ? decodeWaxCursor(input.cursor) : undefined;
                const lotQuery = { q: input.q };
                const nonEmpty = !input.includeEmpty;
                const limit = input.limit ?? PAGE_MAX_LIMIT;
                const readLots = async (beforeId, budget) => {
                    // Lots are flat, so one batch size fits both formats.
                    const batch = Math.min(limit, PAGE_BATCH.compact);
                    const list = await listWaxLots(db, context.userId, { ...lotQuery, limit: batch + 1, offset: 0 }, { nonEmpty, beforeId });
                    return {
                        total: list.total,
                        ...pageResult(list.results, {
                            batch,
                            budget,
                            cursor: (row) => encodeCursor(['lots', Number(row.id)]),
                        }),
                    };
                };
                const readOperations = async (after, budget) => {
                    const batch = Math.min(limit, PAGE_BATCH.full);
                    const list = await listWaxOperations(db, context.userId, {
                        q: input.q,
                        from: input.dateStart,
                        to: input.dateEnd,
                        type: input.operationType,
                        limit: batch + 1,
                        offset: 0,
                    }, after);
                    return {
                        total: list.total,
                        ...pageResult(list.results, {
                            batch,
                            record: input.format === 'full'
                                ? undefined
                                : (row) => compactRow(row, COMPACT_ACTOR_FIELDS),
                            budget,
                            cursor: (row) => encodeCursor([
                                'operations',
                                String(row.date).slice(0, 10),
                                Number(row.id),
                            ]),
                        }),
                    };
                };
                if (cursor?.list === 'lots') {
                    return {
                        format: input.format,
                        lots: await readLots(cursor.id, PAGE_BUDGET),
                    };
                }
                if (cursor?.list === 'operations') {
                    return {
                        format: input.format,
                        operations: await readOperations({ date: cursor.date, id: cursor.id, sort: 'newest' }, PAGE_BUDGET),
                    };
                }
                const productSummary = await summarizeWaxLots(db, context.userId, lotQuery, nonEmpty);
                // Lots get at most half of the page, operations the rest.
                const budget = PAGE_BUDGET - JSON.stringify(productSummary).length;
                const lots = await readLots(undefined, Math.floor(budget / 2));
                const operations = await readOperations(undefined, budget - JSON.stringify(lots).length);
                return { format: input.format, lots, productSummary, operations };
            },
        }),
        /**
         * Create Wax Operation Tool
         * Records a stock movement in the wax ledger
         */
        createWaxOperation: tool({
            description: 'Create a wax ledger operation in kg with 0.01 kg precision. Production and purchase require outputs only; production also requires originTypeId. Processing and contract processing require inputs and outputs. Use and sale require inputs only. Purchase and contract processing require counterparty. Use the wax inventory interface for stock corrections. New output lots need productId; code is generated automatically when omitted. Resolve product/origin IDs via fetchOptions and lot IDs via fetchWaxLedger.',
            inputSchema: createWaxOperationToolSchema,
            execute: async (input) => {
                const operation = await createWaxOperation(db, { companyId: context.userId, beeId: context.beeId }, {
                    date: input.date,
                    type: input.type,
                    counterparty: input.counterparty,
                    reference: input.reference,
                    url: input.url,
                    note: input.note,
                    origin_type_id: input.originTypeId,
                    hive_ids: input.hiveIds,
                    inputs: input.inputs.map((line) => ({
                        lot_id: line.lotId,
                        quantity_kg: line.quantityKg,
                    })),
                    outputs: input.outputs.map((line) => ({
                        lot_id: line.lotId,
                        code: line.code,
                        product_id: line.productId,
                        note: line.note,
                        quantity_kg: line.quantityKg,
                    })),
                });
                return {
                    success: true,
                    message: `Created wax operation ${operation.id}`,
                    ids: [operation.id],
                    operation,
                };
            },
        }),
        /**
         * Reverse Wax Operation Tool
         * Creates an auditable counter-entry instead of deleting data
         */
        reverseWaxOperation: tool({
            description: 'Reverse one wax operation by creating an auditable correction with opposite booking lines. Use this instead of deleting wax ledger data. An operation can only be reversed once, and reversal operations cannot themselves be reversed.',
            inputSchema: reverseWaxOperationToolSchema,
            execute: async (input) => {
                const operation = await reverseWaxOperation(db, { companyId: context.userId, beeId: context.beeId }, input.operationId);
                return {
                    success: true,
                    message: `Reversed wax operation ${input.operationId}`,
                    ids: [operation.id],
                    operation,
                };
            },
        }),
        /**
         * Get Hive Statistics Tool
         * Returns hive count totals and per apiary
         */
        getHiveStatistics: tool({
            description: 'Get hive count statistics including total counts and counts per apiary. Useful for getting an overview of the beekeeping operation size.',
            inputSchema: z.object({
                date: z
                    .string()
                    .optional()
                    .describe('Date for historical apiary counts in YYYY-MM-DD format (default: today)'),
            }),
            execute: async (input) => {
                const totalResult = await listHiveCountTotal(db, context.userId);
                const apiaryResult = await listHiveCountByApiary(db, context.userId, new Date(input.date ?? new Date()));
                return {
                    total: totalResult,
                    byApiary: apiaryResult,
                };
            },
        }),
        /**
         * Get Harvest Statistics Tool
         * Returns harvest statistics grouped by year, apiary, and type
         */
        getHarvestStatistics: tool({
            description: 'Get honey harvest statistics including yearly totals, per-apiary breakdown, and by harvest type. Shows amounts, averages, and hive counts.',
            inputSchema: z.object({
                year: z
                    .number()
                    .optional()
                    .describe('Filter by year (default: current year for apiary/type, all years for yearly)'),
            }),
            execute: async (input) => {
                const currentYear = input.year ?? new Date().getFullYear();
                const filters = JSON.stringify([{ year: currentYear }]);
                const [yearResult, apiaryResult, typeResult] = await Promise.all([
                    listTaskStatisticsSummary(db, context.userId, 'harvest', 'year', {}),
                    listTaskStatisticsSummary(db, context.userId, 'harvest', 'apiary', {
                        filters,
                    }),
                    listTaskStatisticsSummary(db, context.userId, 'harvest', 'type', {
                        filters,
                    }),
                ]);
                return {
                    year: currentYear,
                    byYear: yearResult,
                    byApiary: apiaryResult,
                    byType: typeResult,
                };
            },
        }),
        /**
         * Get Feed Statistics Tool
         * Returns feed statistics grouped by year, apiary, and type
         */
        getFeedStatistics: tool({
            description: 'Get feeding statistics including yearly totals, per-apiary breakdown, and by feed type. Shows amounts and averages.',
            inputSchema: z.object({
                year: z
                    .number()
                    .optional()
                    .describe('Filter by year (default: current year for apiary/type, all years for yearly)'),
            }),
            execute: async (input) => {
                const currentYear = input.year ?? new Date().getFullYear();
                const filters = JSON.stringify([{ year: currentYear }]);
                const [yearResult, apiaryResult, typeResult] = await Promise.all([
                    listTaskStatisticsSummary(db, context.userId, 'feed', 'year', {}),
                    listTaskStatisticsSummary(db, context.userId, 'feed', 'apiary', {
                        filters,
                    }),
                    listTaskStatisticsSummary(db, context.userId, 'feed', 'type', {
                        filters,
                    }),
                ]);
                return {
                    year: currentYear,
                    byYear: yearResult,
                    byApiary: apiaryResult,
                    byType: typeResult,
                };
            },
        }),
        /**
         * Get Treatment Statistics Tool
         * Returns treatment statistics grouped by year, apiary, and type
         */
        getTreatmentStatistics: tool({
            description: 'Get treatment statistics including yearly totals, per-apiary breakdown, and by treatment type. Useful for analyzing Varroa treatment patterns.',
            inputSchema: z.object({
                year: z
                    .number()
                    .optional()
                    .describe('Filter by year (default: current year for apiary/type, all years for yearly)'),
            }),
            execute: async (input) => {
                const currentYear = input.year ?? new Date().getFullYear();
                const filters = JSON.stringify([{ year: currentYear }]);
                const [yearResult, apiaryResult, typeResult] = await Promise.all([
                    listTaskStatisticsSummary(db, context.userId, 'treatment', 'year', {}),
                    listTaskStatisticsSummary(db, context.userId, 'treatment', 'apiary', {
                        filters,
                    }),
                    listTaskStatisticsSummary(db, context.userId, 'treatment', 'type', {
                        filters,
                    }),
                ]);
                return {
                    year: currentYear,
                    byYear: yearResult,
                    byApiary: apiaryResult,
                    byType: typeResult,
                };
            },
        }),
        /**
         * B.tree Documentation Tool
         * Fetches documentation from the b.tree LLM-friendly documentation endpoint
         */
        btreeDocumentation: tool({
            description: 'Fetch sections of the b.tree beekeeping software documentation. Use this to answer questions about how to use the b.tree app, features, and functionality.',
            inputSchema: z.object({
                query: z
                    .string()
                    .optional()
                    .describe('Topic to look up, for example "stock", "offline" or "premium price". Without a query, the tool returns only the list of sections.'),
            }),
            execute: async (input) => {
                const docUrl = 'https://www.btree.at/llms-full.txt';
                try {
                    const response = await fetch(docUrl, {
                        headers: {
                            'User-Agent': 'btree-wizbee/1.0',
                        },
                    });
                    if (!response.ok) {
                        throw new Error(`Failed to fetch documentation: ${response.statusText}`);
                    }
                    const fullDocumentation = await response.text();
                    const documentation = extractRelevantDocumentation(fullDocumentation, input.query);
                    return {
                        documentation,
                        source: docUrl,
                        query: input.query,
                        filtered: Boolean(input.query),
                        // For the usage statistics, and a clear sign for the model.
                        ...(documentation.startsWith(NO_SECTION_NOTE) && { noMatch: true }),
                    };
                }
                catch {
                    return {
                        documentation: 'Unable to fetch documentation at this time. Please try again later or visit https://www.btree.at for help.',
                        source: docUrl,
                        unavailable: true,
                    };
                }
            },
        }),
        /**
         * Sugar Water Calculator Tool
         * Calculates sugar water mixture for bee feeding
         */
        // NOTE: any tool added to this record is automatically wrapped with the
        // structured-error envelope via wrapTools() at the end of this function.
        calculateSugarWater: tool({
            description: 'Calculate sugar water mixture for bee feeding. Provide either sugar or water amount to calculate the mixture. Returns the required amounts and expected stored value.',
            inputSchema: z.object({
                ratio: z
                    .enum(['1:1', '3:2'])
                    .describe('Mixing ratio - 1:1 (light syrup, spring/summer) or 3:2 (heavy syrup, autumn/winter)'),
                sugar: z
                    .number()
                    .optional()
                    .describe('Amount of sugar in kg (provide either sugar OR water, not both)'),
                water: z
                    .number()
                    .optional()
                    .describe('Amount of water in liters (provide either sugar OR water, not both)'),
            }),
            execute: async (input) => {
                const ratioConfig = input.ratio === '1:1'
                    ? { waterFactor: 1, solutionFactor: 0.8 }
                    : { waterFactor: 0.667, solutionFactor: 0.76 };
                const theoreticalFactor = 1.2;
                let sugarKg;
                let waterL;
                if (input.sugar !== undefined && input.sugar > 0) {
                    sugarKg = input.sugar;
                    waterL = Math.round(sugarKg * ratioConfig.waterFactor * 10) / 10;
                }
                else if (input.water !== undefined && input.water > 0) {
                    waterL = input.water;
                    sugarKg = Math.round((waterL / ratioConfig.waterFactor) * 10) / 10;
                }
                else {
                    return {
                        error: 'Please provide either sugar or water amount (greater than 0)',
                    };
                }
                const solutionL = Math.round((sugarKg + waterL) * ratioConfig.solutionFactor * 10) / 10;
                const theoreticalStoredKg = Math.round(sugarKg * theoreticalFactor * 10) / 10;
                return {
                    ratio: input.ratio,
                    ratioDescription: input.ratio === '1:1'
                        ? '1:1 (light syrup - suitable for spring/summer feeding)'
                        : '3:2 (heavy syrup - suitable for autumn/winter feeding)',
                    sugar: {
                        amount: sugarKg,
                        unit: 'kg',
                    },
                    water: {
                        amount: waterL,
                        unit: 'liters',
                    },
                    solution: {
                        amount: solutionL,
                        unit: 'liters',
                        description: 'Total volume of sugar syrup produced',
                    },
                    theoreticalStored: {
                        amount: theoreticalStoredKg,
                        unit: 'kg',
                        description: 'Theoretical amount of honey equivalent stored by bees',
                    },
                };
            },
        }),
    });
}
/**
 * Tool definitions for API route registration
 * These contain metadata about each tool for the /wizbee/tools API
 */
export const wizBeeToolDefinitions = [
    {
        name: 'listApiariesHives',
        title: 'List apiaries and hives',
        description: 'List the apiaries and their active hives for the current user, in pages. When hasMore is true, call again with cursor set to nextCursor.',
        parameters: listApiariesHivesInputSchema,
    },
    {
        name: 'findHives',
        title: 'Find hives',
        description: 'Find colonies / hives by their name/number or by apiary name. Returns hiveId, name, apiary_id and apiary name.',
        parameters: findHivesInputSchema,
    },
    {
        name: 'createApiary',
        title: 'Create apiary',
        description: 'Create a new apiary.',
        parameters: z.object({
            name: z.string().min(3).max(45),
            description: z.string().max(512).optional(),
            latitude: z.number().min(-90).max(90).optional(),
            longitude: z.number().min(-180).max(180).optional(),
            elevation: z.number().int().min(-500).max(9000).nullable().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            url: z.string().max(512).optional(),
            modus: z.boolean().optional(),
        }),
    },
    {
        name: 'patchApiary',
        title: 'Edit apiary',
        description: 'Update an existing apiary by its ID.',
        parameters: z.object({
            id: z.number(),
            name: z.string().min(3).max(45).optional(),
            description: z.string().max(512).optional(),
            latitude: z.number().min(-90).max(90).optional(),
            longitude: z.number().min(-180).max(180).optional(),
            elevation: z.number().int().min(-500).max(9000).nullable().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            url: z.string().max(512).optional(),
            modus: z.boolean().optional(),
        }),
    },
    {
        name: 'createHive',
        title: 'Create hive',
        description: 'Create one hive with its required apiary connection and initial movement.',
        parameters: z.object({
            name: z.string().min(1).max(36).trim(),
            apiaryId: z.number(),
            initialMovementDate: z.string(),
            groupHive: z.number().int().optional().default(0),
            position: z.number().int().optional().default(0),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            modus: z.boolean().optional(),
            modusDate: z.string().optional(),
            sourceId: z.number().int().optional(),
            typeId: z.number().int().optional(),
        }),
    },
    {
        name: 'patchHive',
        title: 'Edit hive',
        description: 'Update an existing hive by its ID.',
        parameters: z.object({
            hiveId: z.number(),
            name: z.string().min(1).max(36).trim().optional(),
            groupHive: z.number().int().optional(),
            position: z.number().int().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            modus: z.boolean().optional(),
            modusDate: z.string().optional(),
            sourceId: z.number().int().optional(),
            typeId: z.number().int().optional(),
        }),
    },
    {
        name: 'listMovements',
        title: 'List hive movements',
        description: 'List hive movements with optional filters, in pages. When hasMore is true, call again with cursor set to nextCursor and the same filters.',
        parameters: listMovementsInputSchema,
    },
    {
        name: 'createMovement',
        title: 'Record hive movement',
        description: 'Create a movement for one hive to an existing apiary.',
        parameters: z.object({
            hiveId: z.number(),
            apiaryId: z.number(),
            date: z.string(),
        }),
    },
    {
        name: 'patchMovement',
        title: 'Edit hive movement',
        description: 'Update an existing movement by its ID.',
        parameters: z.object({
            id: z.number(),
            apiaryId: z.number().optional(),
            date: z.string().optional(),
        }),
    },
    {
        name: 'deleteMovement',
        title: 'Delete hive movement',
        description: 'Delete one movement by its ID. Cannot delete a hive’s last movement.',
        parameters: z.object({
            id: z.number(),
        }),
    },
    {
        name: 'apiaryWeather',
        title: 'Get apiary weather',
        description: 'Get weather and GTS for a specific apiary.',
        parameters: z.object({
            apiaryId: z.number(),
            year: z.number().optional(),
        }),
    },
    {
        name: 'getHiveDetail',
        title: 'Get hive details',
        description: 'Get a detailed static summary for a single hive (queen, location, type, source, neighbours).',
        parameters: z.object({
            hiveId: z.number(),
        }),
    },
    {
        name: 'listQueens',
        title: 'List queens',
        description: 'List queens with birth date, mark colour, race, mating, status, hive and apiary. Defaults to the current queen of each active hive; inactive (dead or lost) queens are included with active=false. Use this for questions about queen age or birth year. Returns pages in birth date order; when hasMore is true, call again with cursor set to nextCursor and the same filters.',
        parameters: listQueensInputSchema,
    },
    {
        name: 'createQueen',
        title: 'Create queen',
        description: CREATE_QUEEN_DESCRIPTION,
        parameters: createQueenInputSchema,
    },
    {
        name: 'patchQueen',
        title: 'Edit queens',
        description: PATCH_QUEEN_DESCRIPTION,
        parameters: patchQueenInputSchema,
    },
    {
        name: 'getHiveTasks',
        title: 'Get hive tasks of a year',
        description: 'Get all tasks (feed, harvest, treatment, checkup, movedate, todo) for a hive or apiary for a given year, as flat records with ids and names. For an apiary with many hives, call it per hive or use fetchTasks with apiaryId.',
        parameters: z.object({
            id: z.number(),
            year: z.number().optional(),
            apiary: z.boolean().optional().default(false),
        }),
    },
    {
        name: 'listCompanyUsers',
        title: 'List company members',
        description: 'List the members of the current company with bee_id, username, email, rank and last visit. Use it to resolve bee_id and edit_id in task records.',
        parameters: z.object({}),
    },
    {
        name: 'fetchOptions',
        title: 'Get account options',
        description: 'Fetch all available option/lookup lists at once (hive types, task types, wax products, wax origin types, etc.).',
        parameters: z.object({
            activeOnly: z.boolean().optional().default(true),
        }),
    },
    {
        name: 'listTags',
        title: 'List tags',
        description: LIST_TAGS_DESCRIPTION,
        parameters: listTagsInputSchema,
    },
    {
        name: 'fetchTasks',
        title: 'Get task records',
        description: 'Fetch individual task records (feed, treatment, harvest, checkup, todo) within a date range, in pages of up to 60,000 characters. For multi-year summaries prefer the statistics tools. When hasMore is true, call again with cursor set to nextCursor and the same filters. For the last action, call each task type with sort newest, limit 1 and dateEnd today.',
        parameters: fetchTasksInputSchema,
    },
    {
        name: 'createFeed',
        title: 'Record feeding',
        description: 'Create a new feed record for one or more hives.',
        parameters: z.object({
            hiveIds: z.array(z.number()).min(1),
            date: z.string(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            amount: z
                .number()
                .optional()
                .describe('Feed quantity per hive. Each hive in hiveIds gets this amount.'),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            done: z.boolean().optional(),
            repeat: z.number().min(0).max(10).optional(),
            interval: z.number().min(0).max(365).optional(),
        }),
    },
    {
        name: 'patchFeed',
        title: 'Edit feedings',
        description: 'Update one or more existing feed records by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
            date: z.string().optional(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            amount: z.number().optional().describe('New feed quantity per hive'),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            done: z.boolean().optional(),
        }),
    },
    {
        name: 'softDeleteFeed',
        title: 'Delete feedings',
        description: 'Soft-delete one or more feed records by their IDs.',
        parameters: z.object({ ids: z.array(z.number()).min(1) }),
    },
    {
        name: 'createHarvest',
        title: 'Record harvest',
        description: 'Create a new harvest record for one or more hives.',
        parameters: z.object({
            hiveIds: z.array(z.number()).min(1),
            date: z.string(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            amount: z
                .number()
                .optional()
                .describe('Harvest weight/quantity per hive. Each hive in hiveIds gets this amount.'),
            water: z.number().optional(),
            frames: z.number().optional(),
            charge: z.string().max(24).optional(),
            note: z.string().max(2000).optional(),
            done: z.boolean().optional(),
            repeat: z.number().min(0).max(10).optional(),
            interval: z.number().min(0).max(365).optional(),
        }),
    },
    {
        name: 'patchHarvest',
        title: 'Edit harvests',
        description: 'Update one or more existing harvest records by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
            date: z.string().optional(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            amount: z
                .number()
                .optional()
                .describe('New harvest weight/quantity per hive'),
            water: z.number().optional(),
            frames: z.number().optional(),
            charge: z.string().max(24).optional(),
            note: z.string().max(2000).optional(),
            done: z.boolean().optional(),
        }),
    },
    {
        name: 'softDeleteHarvest',
        title: 'Delete harvests',
        description: 'Soft-delete one or more harvest records by their IDs.',
        parameters: z.object({ ids: z.array(z.number()).min(1) }),
    },
    {
        name: 'createTreatment',
        title: 'Record treatment',
        description: 'Create a new treatment record for one or more hives.',
        parameters: z.object({
            hiveIds: z.array(z.number()).min(1),
            date: z.string(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            diseaseId: z.number().optional(),
            vetId: z.number().optional(),
            amount: z
                .number()
                .optional()
                .describe('Treatment dose/amount per hive. Each hive in hiveIds gets this amount.'),
            wait: z.number().optional(),
            temperature: z.number().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            done: z.boolean().optional(),
            repeat: z.number().min(0).max(10).optional(),
            interval: z.number().min(0).max(365).optional(),
        }),
    },
    {
        name: 'patchTreatment',
        title: 'Edit treatments',
        description: 'Update one or more existing treatment records by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
            date: z.string().optional(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            diseaseId: z.number().optional(),
            vetId: z.number().optional(),
            amount: z.number().optional().describe('New dose/amount per hive'),
            wait: z.number().optional(),
            temperature: z.number().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            done: z.boolean().optional(),
        }),
    },
    {
        name: 'softDeleteTreatment',
        title: 'Delete treatments',
        description: 'Soft-delete one or more treatment records by their IDs.',
        parameters: z.object({ ids: z.array(z.number()).min(1) }),
    },
    {
        name: 'createCheckup',
        title: 'Record inspection',
        description: 'Create a new checkup/inspection record for one or more hives.',
        parameters: z.object({
            hiveIds: z.array(z.number()).min(1),
            date: z.string(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            done: z.boolean().optional(),
            repeat: z.number().min(0).max(10).optional(),
            interval: z.number().min(0).max(365).optional(),
            queen: z.boolean().optional(),
            queencells: z.boolean().optional(),
            eggs: z.boolean().optional(),
            cappedBrood: z.boolean().optional(),
            brood: z.number().optional(),
            pollen: z.number().optional(),
            comb: z.number().optional(),
            temper: z.number().optional(),
            calmComb: z.number().optional(),
            swarm: z.number().optional(),
            colonyStrength: z.number().optional(),
            springDevelopment: z.number().optional(),
            varroa: z.number().optional(),
            strong: z.number().optional(),
            temperature: z.number().optional(),
            weight: z.number().optional(),
            broodframes: z.number().optional(),
            honeyframes: z.number().optional(),
            foundation: z.number().optional(),
            emptyframes: z.number().optional(),
        }),
    },
    {
        name: 'patchCheckup',
        title: 'Edit inspections',
        description: 'Update one or more existing checkup/inspection records by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
            date: z.string().optional(),
            enddate: z.string().optional(),
            typeId: z.number().optional(),
            note: z.string().max(2000).optional(),
            tagIds: tagIdsToolSchema,
            done: z.boolean().optional(),
            queen: z.boolean().optional(),
            queencells: z.boolean().optional(),
            eggs: z.boolean().optional(),
            cappedBrood: z.boolean().optional(),
            brood: z.number().optional(),
            pollen: z.number().optional(),
            comb: z.number().optional(),
            temper: z.number().optional(),
            calmComb: z.number().optional(),
            swarm: z.number().optional(),
            colonyStrength: z.number().optional(),
            springDevelopment: z.number().optional(),
            varroa: z.number().optional(),
            strong: z.number().optional(),
            temperature: z.number().optional(),
            weight: z.number().optional(),
            broodframes: z.number().optional(),
            honeyframes: z.number().optional(),
            foundation: z.number().optional(),
            emptyframes: z.number().optional(),
        }),
    },
    {
        name: 'softDeleteCheckup',
        title: 'Delete inspections',
        description: 'Soft-delete one or more checkup/inspection records by their IDs.',
        parameters: z.object({ ids: z.array(z.number()).min(1) }),
    },
    {
        name: 'createTodo',
        title: 'Create todo',
        description: 'Create a new todo/reminder.',
        parameters: z.object({
            name: z.string().min(1).max(48),
            date: z.string(),
            note: z.string().max(2000).optional(),
            apiaryId: z.number().optional(),
            repeat: z.number().min(0).max(10).optional(),
            interval: z.number().min(0).max(365).optional(),
        }),
    },
    {
        name: 'patchTodo',
        title: 'Edit todos',
        description: 'Update one or more existing todos by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
            name: z.string().min(1).max(48).optional(),
            date: z.string().optional(),
            note: z.string().max(2000).optional(),
            done: z.boolean().optional(),
            apiaryId: z.number().optional(),
        }),
    },
    {
        name: 'batchDeleteTodo',
        title: 'Delete todos',
        description: 'Delete one or more todos by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
        }),
    },
    {
        name: 'fetchCharges',
        title: 'Get stock charges',
        description: 'Fetch charges: stock movements of the warehouse (German: Lager, Lagerbuchungen) in pages of up to 60,000 characters, with stockSummary (Lagerbestand) on every page. When hasMore is true, call again with cursor set to nextCursor and the same filters.',
        parameters: fetchChargesInputSchema,
    },
    {
        name: 'createCharge',
        title: 'Record stock charge',
        description: 'Create a new charge: a stock movement in the warehouse (German: Lagerbuchung) for sugar, treatments, honey jars, etc.',
        parameters: z.object({
            name: z.string().min(1).max(100),
            date: z.string(),
            amount: z.number().optional(),
            price: z.number().optional(),
            typeId: z.number().optional(),
            charge: z.string().max(24).optional(),
            bestbefore: z.string().optional(),
            kind: z.string().optional(),
            note: z.string().max(2000).optional(),
            url: z.string().max(512).optional(),
        }),
    },
    {
        name: 'patchCharge',
        title: 'Edit stock charges',
        description: 'Update one or more existing charges (stock movements, German: Lagerbuchungen) by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
            name: z.string().optional(),
            date: z.string().optional(),
            amount: z.number().optional(),
            price: z.number().optional(),
            typeId: z.number().optional(),
            charge: z.string().max(24).optional(),
            bestbefore: z.string().optional(),
            kind: z.string().optional(),
            note: z.string().max(2000).optional(),
            url: z.string().max(512).optional(),
        }),
    },
    {
        name: 'softDeleteCharge',
        title: 'Delete stock charges',
        description: 'Soft-delete one or more charges (stock movements, German: Lagerbuchungen) by their IDs.',
        parameters: z.object({
            ids: z.array(z.number()).min(1),
        }),
    },
    {
        name: 'fetchWaxLedger',
        title: 'Get wax ledger',
        description: 'Fetch wax lots, current stock, product summary and wax operations in pages. Lots and operations each have hasMore and nextCursor; send that nextCursor as cursor to get the next page of that list.',
        parameters: fetchWaxLedgerToolSchema,
    },
    {
        name: 'createWaxOperation',
        title: 'Record wax operation',
        description: 'Create a wax ledger operation.',
        parameters: createWaxOperationToolSchema,
    },
    {
        name: 'reverseWaxOperation',
        title: 'Reverse wax operation',
        description: 'Reverse a wax operation through an auditable correction entry.',
        parameters: reverseWaxOperationToolSchema,
    },
    {
        name: 'getHiveStatistics',
        title: 'Get hive statistics',
        description: 'Get hive count statistics (total and per apiary).',
        parameters: z.object({
            date: z.string().optional(),
        }),
    },
    {
        name: 'getHarvestStatistics',
        title: 'Get harvest statistics',
        description: 'Get harvest statistics (by year, apiary, type).',
        parameters: z.object({
            year: z.number().optional(),
        }),
    },
    {
        name: 'getFeedStatistics',
        title: 'Get feeding statistics',
        description: 'Get feed statistics (by year, apiary, type).',
        parameters: z.object({
            year: z.number().optional(),
        }),
    },
    {
        name: 'getTreatmentStatistics',
        title: 'Get treatment statistics',
        description: 'Get treatment statistics (by year, apiary, type).',
        parameters: z.object({
            year: z.number().optional(),
        }),
    },
    {
        name: 'btreeDocumentation',
        title: 'Search b.tree documentation',
        description: 'Fetch b.tree software documentation sections for a query. Without a query, returns only the list of sections.',
        parameters: z.object({
            query: z.string().optional(),
        }),
    },
    {
        name: 'calculateSugarWater',
        title: 'Calculate sugar syrup',
        description: 'Calculate sugar water mixture for bee feeding.',
        parameters: z.object({
            ratio: z.enum(['1:1', '3:2']),
            sugar: z.number().optional(),
            water: z.number().optional(),
        }),
    },
];
/**
 * Execute a tool by name with given input and context
 * Used by the /wizbee/tools API endpoints
 */
export async function executeWizBeeTool(db, toolName, input, context) {
    const tools = createWizBeeTools(db, context);
    const toolFn = tools[toolName];
    if (!toolFn || typeof toolFn.execute !== 'function') {
        Logger.getInstance().log('warn', `Unknown tool: ${toolName}`, {
            toolName,
        });
        throw new Error(`Unknown tool: ${toolName}`);
    }
    const validatedInput = toolFn.inputSchema.parse(input);
    return toolFn.execute(validatedInput);
}
