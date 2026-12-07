// The DAAD changes that wait for a person (GM-28d).
//
//   npm run daad:changes                    list the pending changes
//   npm run daad:changes -- --apply <id>    apply one (hide, show again, or take the new page)
//   npm run daad:changes -- --dismiss <id>  "I know": it is not shown again for the same difference
import { applyChange, dismissChange, listPending } from '../src/daad/daad.run';
import { option, runCommand } from './daad-context';

runCommand(async (ctx) => {
  const toApply = option('--apply');
  const toDismiss = option('--dismiss');
  if (toApply) {
    console.log(await applyChange(ctx, toApply));
    return;
  }
  if (toDismiss) {
    await dismissChange(ctx.prisma, toDismiss);
    console.log(`Dismissed ${toDismiss}`);
    return;
  }
  const pending = await listPending(ctx.prisma);
  if (pending.length === 0) {
    console.log('No pending DAAD changes.');
    return;
  }
  for (const c of pending) {
    const fields = Array.isArray(c.changes)
      ? (c.changes as Array<{ field: string; wordingOnly: boolean }>)
          .map((x) => (x.wordingOnly ? `${x.field} (wording)` : x.field))
          .join(', ')
      : '';
    console.log(
      `${c.id}  ${c.kind.padEnd(8)} ${c.daadRef} ${c.program?.name ?? '(deleted)'}` +
        `${fields ? ` [${fields}]` : ''}\n    why: ${c.reason ?? '-'}`,
    );
  }
  console.log(`${pending.length} pending. Details: the run's report.json.`);
});
