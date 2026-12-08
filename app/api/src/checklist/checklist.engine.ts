// The checklist engine (GM-19): a pure function. No database, no clock, no AI.
// Same input, same output, so every rule can be tested with plain objects.
import { StepItem } from '../content/content.schema';
import {
  Checklist,
  ChecklistDocument,
  ChecklistInput,
  ChecklistNote,
  ChecklistProfile,
  ChecklistProgram,
  ChecklistStep,
} from './checklist.types';

// Step 1: does a step apply? Every key in `when` must match.
//   'no'      -> the step is dropped
//   'unknown' -> a profile fact is missing, so the step stays but is marked conditional
// Program conditions (route, language_test) also say WHICH programs cause the step.
function selectStep(
  step: StepItem,
  profile: ChecklistProfile,
  programs: ChecklistProgram[],
): ChecklistStep | null {
  const when = step.when;
  const unknownFacts: ChecklistStep['unknownFacts'] = [];
  let neededBy: string[] = [];

  if (when?.university_kind) {
    if (profile.universityKind === undefined) {
      unknownFacts.push('university_kind');
    } else if (profile.universityKind !== when.university_kind) {
      return null;
    }
  }

  if (when?.required_if_anabin_status) {
    const status = profile.anabinStatus;
    if (status === undefined) {
      unknownFacts.push('university_status');
    } else if (!when.required_if_anabin_status.includes(status)) {
      // Rated, but the rating alone does not settle it: the student's degree decides (step a2).
      unknownFacts.push('degree_in_anabin');
    }
  }

  if (when?.route || when?.language_test) {
    const causing = programs.filter(
      (p) =>
        (!when.route || when.route.includes(p.route)) &&
        (!when.language_test || p.requiresLanguageTest),
    );
    if (causing.length === 0) return null;
    neededBy = causing.map((p) => p.id);
  }

  return {
    step,
    status: unknownFacts.length > 0 ? 'conditional' : 'required',
    unknownFacts,
    neededBy,
  };
}

// Step 2 and 3: order the kept steps so every step comes after the steps it needs.
// Dependencies on dropped steps are ignored (a public-university student never waits for the
// Supreme Council stamp). depends_on_any only counts the members that were kept.
// Among steps that are ready at the same time, lower phase_order goes first, then file order,
// so the result is stable.
function orderSteps(kept: ChecklistStep[]): ChecklistStep[] {
  const byKey = new Map(kept.map((c) => [c.step.key, c]));
  const fileIndex = new Map(kept.map((c, i) => [c.step.key, i]));
  const waitingFor = new Map(
    kept.map((c) => [
      c.step.key,
      new Set(
        [...c.step.depends_on, ...c.step.depends_on_any].filter((k) =>
          byKey.has(k),
        ),
      ),
    ]),
  );

  const ordered: ChecklistStep[] = [];
  const remaining = new Set(byKey.keys());
  while (remaining.size > 0) {
    const ready = [...remaining].filter((k) => waitingFor.get(k)!.size === 0);
    if (ready.length === 0) {
      // The content validator already rejects cycles; this only guards a bad direct call.
      throw new Error(
        `Checklist: dependency cycle among ${[...remaining].join(', ')}`,
      );
    }
    ready.sort(
      (a, b) =>
        byKey.get(a)!.step.phase_order - byKey.get(b)!.step.phase_order ||
        fileIndex.get(a)! - fileIndex.get(b)!,
    );
    const next = ready[0];
    ordered.push(byKey.get(next)!);
    remaining.delete(next);
    for (const waiting of waitingFor.values()) waiting.delete(next);
  }
  return ordered;
}

// Step 4: documents. A document is on the list when one of its steps was kept, when it has no
// steps at all (general papers such as the CV), or when a program names it. Each appears once.
// neededBy empty means every student; once a document is needed by everyone it stays that way.
function selectDocuments(
  input: ChecklistInput,
  steps: ChecklistStep[],
): ChecklistDocument[] {
  const { documents } = input.content;
  const known = new Set(documents.map((d) => d.key));
  const stepPosition = new Map(steps.map((c, i) => [c.step.key, i]));

  // document key -> program ids that name it
  const namedBy = new Map<string, string[]>();
  for (const p of input.programs) {
    for (const key of p.documentKeys ?? []) {
      if (!known.has(key)) {
        throw new Error(`Program "${p.id}": unknown document "${key}"`);
      }
      namedBy.set(key, [...(namedBy.get(key) ?? []), p.id]);
    }
  }

  const picked: { doc: ChecklistDocument; position: number }[] = [];
  for (const document of documents) {
    const keptSteps = document.steps.filter((k) => stepPosition.has(k));
    const hasNoSteps = document.steps.length === 0;
    const programs = namedBy.get(document.key) ?? [];
    if (keptSteps.length === 0 && !hasNoSteps && programs.length === 0)
      continue;

    // Needed by everyone when it is general or any of its kept steps is for everyone.
    const stepOwners = keptSteps.map(
      (k) => steps[stepPosition.get(k)!].neededBy,
    );
    const forEveryone =
      hasNoSteps ||
      (stepOwners.length > 0 && stepOwners.some((o) => o.length === 0));
    const neededBy = forEveryone
      ? []
      : [...new Set([...stepOwners.flat(), ...programs])];

    picked.push({
      doc: { document, stepKeys: keptSteps, neededBy },
      position:
        keptSteps.length > 0
          ? Math.min(...keptSteps.map((k) => stepPosition.get(k)!))
          : Number.POSITIVE_INFINITY,
    });
  }
  // Array.sort is stable, so documents with the same position keep their file order.
  return picked.sort((a, b) => a.position - b.position).map((p) => p.doc);
}

export function buildChecklist(input: ChecklistInput): Checklist {
  const kept = input.content.steps
    .map((s) => selectStep(s, input.profile, input.programs))
    .filter((c): c is ChecklistStep => c !== null);
  const steps = orderSteps(kept);

  // We have no sourced steps for applying directly to a university yet, so say so.
  const direct = input.programs.filter((p) => p.route === 'direct');
  const notes: ChecklistNote[] =
    direct.length > 0
      ? [{ code: 'direct_route_no_steps', programIds: direct.map((p) => p.id) }]
      : [];

  return { steps, documents: selectDocuments(input, steps), notes };
}
