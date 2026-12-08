// Delete programs that are out of scope, for good (GM-28d). Destructive, so:
//   - without --confirm it only shows what it would delete;
//   - it asks DAAD live and refuses any id that is in the two filters right now;
//   - it refuses protected programs (hand-entered, verified, checked).
//
//   npm run daad:delete -- --ids 3690,3885            show the plan
//   npm run daad:delete -- --ids 3690,3885 --confirm  delete
import { deletePrograms } from '../src/daad/daad.run';
import { flag, option, runCommand } from './daad-context';

runCommand(async (ctx) => {
  const raw = option('--ids');
  const ids = (raw ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length === 0) throw new Error('Give the DAAD ids: --ids 3690,3885');
  const confirm = flag('--confirm');
  const plan = await deletePrograms(ctx, ids, { confirm });

  console.log(
    confirm ? 'DELETED:' : 'Would delete (dry run, add --confirm to delete):',
  );
  for (const p of plan.toDelete) {
    console.log(
      `  ${p.daadRef} ${p.name} (${p.university}): ${p.facts} facts, ${p.shortlists} shortlists, ${p.extractions} extractions`,
    );
  }
  for (const r of plan.refused) console.log(`  REFUSED ${r}`);
  for (const n of plan.notFound) console.log(`  not in the database: ${n}`);
  if (plan.universitiesLeftEmpty.length > 0) {
    console.log(
      `  universities left with no program (deleted too): ${plan.universitiesLeftEmpty.join('; ')}`,
    );
  }
  console.log(
    `${plan.toDelete.length} program(s), ${plan.refused.length} refused, ${plan.notFound.length} not found.`,
  );
});
