// The engine already puts steps in the order the student should do them. This only cuts that
// list into phases for the headings, and never reorders: a phase is a run of neighbours.
export function groupByPhase<T extends { step: { phase: string } }>(
  items: T[],
): Array<{ phase: string; items: T[] }> {
  const groups: Array<{ phase: string; items: T[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.phase === item.step.phase) last.items.push(item);
    else groups.push({ phase: item.step.phase, items: [item] });
  }
  return groups;
}
