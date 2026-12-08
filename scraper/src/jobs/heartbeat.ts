import type { JobDefinition } from './types.js';

// The test job from the GM-29 board: it does nothing except prove that the scheduler fires, the
// runner picks the job up and the log shows it. Since GM-28d the real scheduled job is
// daad-sync-due, so this one is no longer registered; it stays only for queue.integration.spec.ts.
export const heartbeat: JobDefinition = {
  name: 'heartbeat',
  schedule: '* * * * *', // every minute (pg-boss checks schedules about every 30 seconds)
  handler: (job, log) => {
    log.info('heartbeat', { jobId: job.id });
    return Promise.resolve();
  },
};
