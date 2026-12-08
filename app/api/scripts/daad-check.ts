// Weekly DAAD list check (GM-28d): the two filters and the tags, plus pages of new programs.
//
//   npm run daad:check               check and apply (new programs added, gone ones hidden)
//   npm run daad:check -- --dry-run  check and report only; no program is changed
//
// Exit code 2 = refused (the report says why), 1 = error, 0 = fine.
import { runListCheck } from '../src/daad/daad.run';
import { flag, runCommand } from './daad-context';

runCommand(async (ctx) => {
  const result = await runListCheck(ctx, { dryRun: flag('--dry-run') });
  console.log(`List check ${result.status}: ${JSON.stringify(result.counts)}`);
  for (const r of result.refusals) console.log(`  refused: ${r}`);
  console.log(`Report: ${result.reportFile}`);
  return result.status === 'refused' ? 2 : 0;
});
