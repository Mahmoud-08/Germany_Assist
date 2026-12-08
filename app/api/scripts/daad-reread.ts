// Monthly DAAD page re-read (GM-28d): every listed program's page again (about 25 minutes).
//
//   npm run daad:reread                       read, diff, apply what is safe
//   npm run daad:reread -- --dry-run          read and report only
//   npm run daad:reread -- --limit 10         only the first 10 programs (a trial)
//   npm run daad:reread -- --from-run <id> --accept-mass-change
//       apply a refused run's saved pages after you read its report (the new edition each August)
//
// Exit code 2 = refused (the report says why), 1 = error, 0 = fine.
import { runPageReread } from '../src/daad/daad.run';
import { flag, option, runCommand } from './daad-context';

runCommand(async (ctx) => {
  const limit = option('--limit');
  const result = await runPageReread(ctx, {
    dryRun: flag('--dry-run'),
    fromRunId: option('--from-run'),
    acceptMassChange: flag('--accept-mass-change'),
    limit: limit ? Number(limit) : undefined,
  });
  console.log(
    `Page re-read ${result.status} (run ${result.runId}): ${JSON.stringify(result.counts)}`,
  );
  for (const r of result.refusals) console.log(`  refused: ${r}`);
  console.log(`Report: ${result.reportFile}`);
  return result.status === 'refused' ? 2 : 0;
});
