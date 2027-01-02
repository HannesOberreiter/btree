/**
 * Running WizBee answers, so that Stop can cancel the work on the server and
 * not only the connection.
 *
 * Kept in memory: production runs one server process. With more processes the
 * cancel request could reach another process, and this needs Redis.
 */
interface WizBeeRun {
  beeId: number;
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
  runs.set(key, { beeId, requestId, chatId, controller, finished, finish });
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
  run.controller.abort('stopped');
  return true;
}

/** The answers of a chat in the order of their questions. */
function chatRuns(beeId: number, chatId: string): WizBeeRun[] {
  return [...runs.values()].filter(
    (run) => run.beeId === beeId && run.chatId === chatId,
  );
}

/** Request ID of the answer that runs in this chat. */
export function runningRequestId(beeId: number, chatId: string): string | null {
  return chatRuns(beeId, chatId)[0]?.requestId ?? null;
}

/** Stop the running answer and the waiting questions of a chat. */
export function cancelChatRuns(beeId: number, chatId: string): void {
  for (const run of chatRuns(beeId, chatId)) run.controller.abort('stopped');
}

/**
 * Wait until the earlier answers in the same chat are saved, so that the
 * turns are in order and only one runs at a time. The run is registered
 * already, so it can be stopped while it waits.
 */
export async function waitForTurn(
  beeId: number,
  requestId: string,
  maxMs = 10_000,
): Promise<'ready' | 'busy' | 'stopped'> {
  const own = runs.get(runKey(beeId, requestId));
  if (!own?.chatId) return 'ready';
  const { signal } = own.controller;

  let wake = () => {};
  const interrupted = new Promise<void>((resolve) => {
    wake = resolve;
  });
  let isTimeUp = false;
  const timer = setTimeout(() => {
    isTimeUp = true;
    wake();
  }, maxMs);
  signal.addEventListener('abort', wake, { once: true });
  try {
    for (;;) {
      if (signal.aborted) return 'stopped';
      const [first] = chatRuns(beeId, own.chatId);
      if (!first || first === own) return 'ready';
      if (isTimeUp) return 'busy';
      await Promise.race([first.finished, interrupted]);
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', wake);
  }
}
