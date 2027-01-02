/**
 * Running WizBee answers, so that Stop can cancel the work on the server and
 * not only the connection.
 *
 * Kept in memory: production runs one server process. With more processes the
 * cancel request could reach another process, and this needs Redis.
 */
const runs = new Map();
/** The account is part of the key, so nobody can stop the answer of others. */
function runKey(beeId, requestId) {
    return `${beeId}:${requestId}`;
}
/** Returns false when this request ID already runs. */
export function registerWizBeeRun(beeId, requestId, controller) {
    const key = runKey(beeId, requestId);
    if (runs.has(key))
        return false;
    runs.set(key, controller);
    return true;
}
export function finishWizBeeRun(beeId, requestId) {
    runs.delete(runKey(beeId, requestId));
}
/** Returns false when the answer is not running (any more). */
export function cancelWizBeeRun(beeId, requestId) {
    const controller = runs.get(runKey(beeId, requestId));
    if (!controller)
        return false;
    controller.abort('stopped');
    return true;
}
