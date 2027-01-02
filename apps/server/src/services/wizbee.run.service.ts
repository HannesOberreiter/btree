/**
 * Running WizBee answers, so that Stop can cancel the work on the server and
 * not only the connection.
 *
 * Kept in memory: production runs one server process. With more processes the
 * cancel request could reach another process, and this needs Redis.
 */
interface WizBeeRun {
  requestId: string;
  chatId: string | undefined;
  controller: AbortController;
  /** Resolves when the answer is complete and saved. */
  finished: Promise<void>;
  finish: () => void;
}

/** The account is part of the key, so nobody can stop the answer of others. */
const runs = new Map<string, WizBeeRun>();

function runKey(beeId: number, requestId: string): string {
  return `${beeId}:${requestId}`;
}

/** Returns false when this request ID already runs. */
export function registerWizBeeRun(
  beeId: number,
  requestId: string,
  controller: AbortController,
  chatId?: string,
): boolean {
  const key = runKey(beeId, requestId);
  if (runs.has(key)) return false;
  let finish = () => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  runs.set(key, { requestId, chatId, controller, finished, finish });
  return true;
}

export function finishWizBeeRun(beeId: number, requestId: string): void {
  const key = runKey(beeId, requestId);
  runs.get(key)?.finish();
  runs.delete(key);
}

/** Returns false when the answer is not running (any more). */
export function cancelWizBeeRun(beeId: number, requestId: string): boolean {
  const run = runs.get(runKey(beeId, requestId));
  if (!run) return false;
  run.controller.abort();
  return true;
}

function findChatRun(beeId: number, chatId: string): WizBeeRun | undefined {
  for (const [key, run] of runs) {
    if (run.chatId === chatId && key === runKey(beeId, run.requestId)) {
      return run;
    }
  }
  return undefined;
}

/** Request ID of the answer that runs in this chat. */
export function runningRequestId(beeId: number, chatId: string): string | null {
  return findChatRun(beeId, chatId)?.requestId ?? null;
}

/**
 * Wait until no answer runs in this chat, so that the turns are saved in
 * order. Returns false when one still runs after the time limit.
 */
export async function waitForChat(
  beeId: number,
  chatId: string,
  maxMs = 10_000,
): Promise<boolean> {
  const end = Date.now() + maxMs;
  for (;;) {
    const run = findChatRun(beeId, chatId);
    if (!run) return true;
    const remaining = end - Date.now();
    if (remaining <= 0) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      run.finished,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, remaining);
      }),
    ]);
    clearTimeout(timer);
  }
}
