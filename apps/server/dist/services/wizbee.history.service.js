/** A turn is a question with its tool calls and its answer. */
const MAX_HISTORY_TURNS = 10;
/**
 * Tool results are most of the input tokens. The latest turns keep them, so
 * that "yes, proceed" can use the IDs of the proposal. Older ones are cut.
 */
const TURNS_WITH_TOOL_RESULTS = 2;
const MAX_RESULT_CHARS = 8_000;
const MAX_ALL_RESULTS_CHARS = 40_000;
const MAX_OLD_RESULT_CHARS = 300;
export const SHORTENED_NOTE = '… [shortened, call the tool again if you need the full result]';
export const UNKNOWN_RESULT = 'Result unknown: the chat was interrupted. The tool may have run. Check the current data before you repeat a write.';
export const STOPPED_ANSWER = '[The answer was stopped before it was complete.]';
function splitTurns(history) {
    const turns = [];
    history.forEach((message, i) => {
        // One question with several lines arrives as several user messages.
        const startsTurn = i === 0 || (message.role === 'user' && history[i - 1].role !== 'user');
        if (startsTurn) {
            turns.push([message]);
        }
        else {
            turns.at(-1).push(message);
        }
    });
    return turns;
}
/** Shorten the tool results. The newest results get their space first. */
function shortenResults(turns) {
    const shortened = turns.map((turn) => [...turn]);
    let remaining = MAX_ALL_RESULTS_CHARS;
    for (let t = shortened.length - 1; t >= 0; t--) {
        const turn = shortened[t];
        const isRecent = t >= shortened.length - TURNS_WITH_TOOL_RESULTS;
        for (let m = turn.length - 1; m >= 0; m--) {
            if (turn[m].role !== 'tool')
                continue;
            const output = turn[m].toolOutput ?? UNKNOWN_RESULT;
            const limit = isRecent
                ? Math.max(MAX_OLD_RESULT_CHARS, Math.min(MAX_RESULT_CHARS, remaining))
                : MAX_OLD_RESULT_CHARS;
            const toolOutput = output.length > limit
                ? output.slice(0, limit) + SHORTENED_NOTE
                : output;
            remaining -= Math.min(output.length, limit);
            turn[m] = { ...turn[m], toolOutput };
        }
    }
    return shortened;
}
/** Mistral rejects a request with tool arguments that are not valid JSON. */
function toolArguments(input) {
    try {
        const parsed = JSON.parse(input ?? '{}');
        return parsed && typeof parsed === 'object' ? JSON.stringify(parsed) : '{}';
    }
    catch {
        return '{}';
    }
}
/**
 * Map the chat history of the web app onto Mistral chat messages.
 *
 * Mistral needs each tool result directly after the assistant message with its
 * call, and an assistant message between a tool result and the next question.
 */
export function buildHistoryMessages(history) {
    const turns = shortenResults(splitTurns(history).slice(-MAX_HISTORY_TURNS));
    const messages = [];
    let toolCallCount = 0;
    /** Assistant message that collects the calls of consecutive tool messages. */
    let caller = null;
    for (const message of turns.flat()) {
        if (message.role === 'tool') {
            if (!caller) {
                const last = messages.at(-1);
                if (last?.role === 'assistant') {
                    caller = last;
                }
                else {
                    caller = { role: 'assistant', content: '' };
                    messages.push(caller);
                }
                caller.toolCalls = [];
            }
            const name = message.toolName ?? message.content;
            // Mistral accepts only IDs with exactly 9 letters or digits.
            const id = `h${String(toolCallCount++).padStart(8, '0')}`;
            caller.toolCalls.push({
                id,
                type: 'function',
                function: { name, arguments: toolArguments(message.toolInput) },
            });
            messages.push({
                role: 'tool',
                name,
                toolCallId: id,
                content: message.toolOutput,
            });
            continue;
        }
        caller = null;
        if (message.role === 'user') {
            if (messages.at(-1)?.role === 'tool') {
                messages.push({ role: 'assistant', content: STOPPED_ANSWER });
            }
            messages.push({ role: 'user', content: message.content });
        }
        else if (message.content) {
            messages.push({ role: 'assistant', content: message.content });
        }
    }
    if (messages.at(-1)?.role === 'tool') {
        messages.push({ role: 'assistant', content: STOPPED_ANSWER });
    }
    return messages;
}
