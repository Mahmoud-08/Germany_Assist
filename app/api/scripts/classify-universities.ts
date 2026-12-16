// GM-69: sets university.kind (the filter group: TU, TH, UAS...) for every university already in
// the database, from its DAAD type and its name (src/programs/institution-kind.ts). New ones get
// it from the DAAD sync. Safe to run again: it only writes `kind`, and only where it changes.
//
//   npm run classify:universities
import { institutionKind } from '../src/programs/institution-kind';
import { runCommand } from './daad-context';

runCommand(async ({ prisma }) => {
  const universities = await prisma.university.findMany({
    select: { id: true, name: true, type: true, kind: true },
    orderBy: { name: 'asc' },
  });
  const counts = new Map<string, number>();
  let changed = 0;
  for (const u of universities) {
    const kind = institutionKind(u.type, u.name);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    if (kind === u.kind) continue;
    await prisma.university.update({ where: { id: u.id }, data: { kind } });
    changed++;
  }
  for (const [kind, n] of counts) console.log(`  ${kind}: ${n}`);
  console.log(`${universities.length} universities, ${changed} changed.`);
  // The ones no rule knows, so a person can look at them.
  for (const u of universities) {
    if (institutionKind(u.type, u.name) === 'unknown')
      console.log(`  unknown: ${u.name} (DAAD: ${u.type})`);
  }
});
