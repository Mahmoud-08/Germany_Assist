// The numbers behind the progress bar (GM-43). Pure functions, no React and no network, so the
// rules can be tested alone. They read the checklist the API built and the keys the student ticked.
//
// What counts as one step in the percentage:
//  - a `required` step counts;
//  - a `conditional` step ("Depends on your university") does not: it may not apply to this
//    student, so counting it would make 100% unreachable. It can still be ticked;
//  - a group of alternatives (`choose_one`: the registrar stamp OR the Higher Education stamp)
//    counts as ONE step, done when either is ticked. Exactly one of them applies to every student,
//    even though we do not know yet which.
interface StepLike {
  step: { key: string; title: string; phase: string; choose_one?: string };
  status: 'required' | 'conditional';
}

export interface Progress {
  done: number; // counted steps ticked
  total: number; // counted steps in this checklist
  percent: number; // whole number, 0 to 100; 0 when nothing counts
  // The first counted step not ticked, in the order the student should do them. For a group of
  // alternatives the titles are joined: "University registrar stamp or Higher Education stamp".
  nextTitle: string | undefined;
  conditionalOpen: number; // conditional steps outside any group, not ticked (not in the percentage)
}

// One counted unit: a single step, or all the alternatives of one group (at the first one's place).
interface Unit<T> {
  members: T[];
  counted: boolean;
}

function unitsOf<T extends StepLike>(steps: T[]): Unit<T>[] {
  const units: Unit<T>[] = [];
  const groups = new Map<string, Unit<T>>();
  for (const s of steps) {
    const group = s.step.choose_one;
    const existing = group ? groups.get(group) : undefined;
    if (existing) {
      existing.members.push(s);
      continue;
    }
    const unit: Unit<T> = {
      members: [s],
      counted: group !== undefined || s.status === 'required',
    };
    if (group) groups.set(group, unit);
    units.push(unit);
  }
  return units;
}

export function progressOf<T extends StepLike>(
  steps: T[],
  doneKeys: string[],
): Progress {
  // Keys of steps that are not in this checklist (a program was removed) are simply never looked up.
  const ticked = new Set(doneKeys);
  const isDone = (u: Unit<T>) => u.members.some((m) => ticked.has(m.step.key));
  const units = unitsOf(steps);
  const counted = units.filter((u) => u.counted);
  const done = counted.filter(isDone).length;
  const next = counted.find((u) => !isDone(u));
  return {
    done,
    total: counted.length,
    percent: counted.length === 0 ? 0 : Math.round((done / counted.length) * 100),
    nextTitle: next?.members.map((m) => m.step.title).join(' or '),
    conditionalOpen: units.filter((u) => !u.counted && !isDone(u)).length,
  };
}

// The same count for one phase (the heading's "2 of 3"). `complete` is true when the phase has at
// least one counted step and all of them are done: a phase with only conditional steps never
// shows as complete, because nothing in it is certain.
export function phaseProgress<T extends StepLike>(
  items: T[],
  doneKeys: string[],
): { done: number; total: number; complete: boolean } {
  const { done, total } = progressOf(items, doneKeys);
  return { done, total, complete: total > 0 && done === total };
}

// For the checkboxes: if another step of the same group is ticked, this one is locked, and the
// answer is that step's title (to say why). Undefined = free to tick, or already ticked itself.
export function lockedBy<T extends StepLike>(
  steps: T[],
  doneKeys: string[],
  key: string,
): string | undefined {
  const me = steps.find((s) => s.step.key === key);
  const group = me?.step.choose_one;
  if (!group || doneKeys.includes(key)) return undefined;
  return steps.find(
    (s) =>
      s.step.key !== key &&
      s.step.choose_one === group &&
      doneKeys.includes(s.step.key),
  )?.step.title;
}
