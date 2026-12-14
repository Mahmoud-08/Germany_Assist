import { ApiKeyError, DailyQuotaError, type ExtractClient } from './client.js';
import { extractProgram, type RunDeps, type RunOutcome } from './run.js';

// GM-66: the fastest run that never costs money. Every free model on the owner's list
// (EXTRACT_MODELS) is a "lane"; all lanes work at the same time, each at its own pace and with its
// own daily quota, taking programs from one shared list.
//
//   - A program is read once, by whichever lane takes it (run.ts: one request, one more only if the
//     answer is invalid; every fact quote-checked and stored as unverified).
//   - A lane whose DAILY quota is used up stops for today and hands its program back.
//   - A lane whose model stays busy (or another API problem) hands the program back too, pauses,
//     and tries again. A program that fails this way 3 times is given up for this run.
//   - When every lane is out of quota, the run ends. What is left waits for the next run (after the
//     reset); programs already done are skipped then (the caller filters them).

export interface Lane {
  model: string;
  client: ExtractClient;
  // Lanes that share an API key (GM-68: "gemini" or "groq"). A refused key stops only the lanes
  // of its group. Left out: one group for all lanes.
  keyGroup?: string;
}

export type ProgramResult =
  | { programId: string; model: string; seconds: number; outcome: RunOutcome }
  | { programId: string; model: string; seconds: number; error: string };

export interface BatchSummary {
  results: ProgramResult[];
  // Programs not read because every lane ran out of quota: the next run picks them up.
  left: string[];
  // Lanes that hit their daily quota.
  outOfQuota: string[];
  // Set when a key was refused: the lanes of that key stopped (all lanes, if they share one key).
  // Programs nobody could read are in `left`.
  stopped?: string;
}

export interface BatchDeps {
  store: RunDeps['store'];
  lanes: Lane[];
  // Called after every program, for the progress line.
  onResult?: (result: ProgramResult) => void;
  sleep?: (ms: number) => Promise<void>;
  // How long a lane rests after a busy model or other API error. Default 3 minutes.
  busyPauseMs?: number;
  // How a lane with nothing to take waits for the others. It must be a real timer (not an
  // instantly resolved promise), or the waiting loop would starve the other lanes' timers.
  idleWait?: () => Promise<void>;
}

const MAX_ERRORS_PER_PROGRAM = 3;
const IDLE_POLL_MS = 1_000;

const realSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function runBatch(
  deps: BatchDeps,
  programIds: string[],
): Promise<BatchSummary> {
  const sleep = deps.sleep ?? realSleep;
  const busyPauseMs = deps.busyPauseMs ?? 3 * 60_000;
  const idleWait = deps.idleWait ?? (() => realSleep(IDLE_POLL_MS));
  const queue = [...programIds];
  const errors = new Map<string, number>();
  const results: ProgramResult[] = [];
  const outOfQuota: string[] = [];
  let stopped: string | undefined;
  // Key groups whose key was refused: their lanes read nothing more.
  const refused = new Set<string>();
  // Programs a lane is reading right now: one may come back to the queue.
  let inFlight = 0;

  const record = (result: ProgramResult) => {
    results.push(result);
    deps.onResult?.(result);
  };

  async function lane({
    model,
    client,
    keyGroup = 'all',
  }: Lane): Promise<void> {
    for (;;) {
      if (refused.has(keyGroup)) return;
      const programId = queue.shift();
      if (programId === undefined) {
        // Nothing to take. If another lane is still reading, its program may come back: wait.
        if (inFlight === 0) return;
        await idleWait();
        continue;
      }
      inFlight++;
      const started = Date.now();
      const seconds = () => Math.round((Date.now() - started) / 1000);
      try {
        const outcome = await extractProgram(
          { store: deps.store, client, model },
          programId,
        );
        record({ programId, model, seconds: seconds(), outcome });
      } catch (error) {
        if (error instanceof ApiKeyError) {
          // Every lane with this key would fail the same way: stop them all, read nothing more
          // with it. Lanes with another key go on.
          queue.unshift(programId);
          refused.add(keyGroup);
          stopped = stopped ? `${stopped}; ${error.message}` : error.message;
          return;
        }
        if (error instanceof DailyQuotaError) {
          // This lane is done for today; another lane reads the program.
          queue.unshift(programId);
          outOfQuota.push(model);
          return;
        }
        const count = (errors.get(programId) ?? 0) + 1;
        errors.set(programId, count);
        if (count >= MAX_ERRORS_PER_PROGRAM) {
          record({
            programId,
            model,
            seconds: seconds(),
            error: String(error),
          });
        } else {
          // Back at the end, for another lane or a later try; this lane rests first.
          queue.push(programId);
          await sleep(busyPauseMs);
        }
      } finally {
        inFlight--;
      }
    }
  }

  await Promise.all(deps.lanes.map((l) => lane(l)));
  return {
    results,
    left: [...queue],
    outOfQuota,
    ...(stopped ? { stopped } : {}),
  };
}
