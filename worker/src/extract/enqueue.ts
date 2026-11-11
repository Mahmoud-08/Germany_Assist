import type { PgBoss } from 'pg-boss';

// The queue name and job payload of the extraction (GM-31), shared by the job and the command.
export const EXTRACT_PROGRAM_QUEUE = 'extract-program';

export interface ExtractProgramPayload {
  programId: string;
  // Ask Claude again even when a run with exactly this input already succeeded.
  force?: boolean;
}

// One job per program. singletonKey = the program, with the queue policy "short": a program that
// is already waiting is not queued twice, so running the command twice is harmless.
export async function enqueueExtraction(
  boss: Pick<PgBoss, 'send'>,
  payload: ExtractProgramPayload,
): Promise<boolean> {
  const id = await boss.send(EXTRACT_PROGRAM_QUEUE, payload, {
    singletonKey: payload.programId,
  });
  return id !== null;
}
