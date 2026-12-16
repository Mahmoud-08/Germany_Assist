// What the timeline page shows and what goes into the calendar file (GM-45). Pure functions: no
// React, no network, no clock. They join the two API answers: POST /timeline has the dates (by
// step key and program id), POST /checklist has the titles and the program names.
import type {
  ChecklistResponse,
  ContentStep,
  Intake,
  TimelineConflict,
  TimelineResponse,
  TimelineStep,
  TimelineVerdict,
} from '../api/client';
import { formatDate, TERM_LABEL } from '../labels';
import type { CalendarEvent } from './ics';

export const VERDICT_LABEL: Record<TimelineVerdict, string> = {
  on_track: 'Enough time for the steps we can time',
  tight: 'Tight',
  impossible: 'Not enough time',
  no_deadline: 'No dates published',
};

export interface ViewStep {
  key: string;
  content: ContentStep;
  conditional: boolean;
  durationDays: number | null;
}

// A step with a date. `action` says what the date means: with a known duration it is the day to
// start; without one all we can say is the day it must be finished.
export interface DatedStep extends ViewStep {
  kind: 'step';
  date: string;
  action: 'start' | 'finish';
  finishBy: string;
  late: boolean; // the date is already past
  // The program whose deadline forces this date, when it is not the one in `countedFrom`.
  setBy?: string;
}

export type RouteItem =
  | DatedStep
  | { kind: 'today'; date: string }
  | { kind: 'opens'; date: string; programId: string; name: string }
  | { kind: 'deadline'; date: string; programId: string; name: string };

export interface TimelineView {
  route: RouteItem[]; // in date order
  // With several dated programs: the earliest deadline, which most dates are counted from.
  countedFrom?: { name: string; date: string };
  undated: ViewStep[]; // still to do, but no program gives a date to count back from
  done: ViewStep[];
  afterAdmission: ViewStep[];
}

// On the same day: today's marker first, then openings, then steps, then deadlines.
const KIND_ORDER = { today: 0, opens: 1, step: 2, deadline: 3 } as const;

export function buildView(
  timeline: TimelineResponse,
  checklist: ChecklistResponse,
): TimelineView {
  const names = new Map(checklist.programs.map((p) => [p.id, p.name]));
  const steps = new Map(checklist.steps.map((s) => [s.step.key, s]));
  const dated = timeline.programs
    .flatMap((p) => (p.deadline ? [{ id: p.programId, date: p.deadline }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
  const earliest = dated.length > 1 ? dated[0] : undefined;

  const viewStep = (key: string, t?: TimelineStep): ViewStep | undefined => {
    const found = steps.get(key);
    if (!found) return undefined;
    return {
      key,
      content: found.step,
      conditional: found.status === 'conditional',
      durationDays: t?.durationDays ?? found.step.estimated_days ?? null,
    };
  };

  const route: RouteItem[] = [{ kind: 'today', date: timeline.today }];
  const undated: ViewStep[] = [];
  const done: ViewStep[] = [];

  for (const t of timeline.steps) {
    const view = viewStep(t.stepKey, t);
    // 'not_needed': the student ticked its alternative, so it drops out of the page.
    if (!view || t.state === 'not_needed') continue;
    if (t.state === 'done') {
      done.push(view);
      continue;
    }
    if (t.startBy === null || t.finishBy === null) {
      undated.push(view);
      continue;
    }
    const action = view.durationDays ? 'start' : 'finish';
    route.push({
      ...view,
      kind: 'step',
      action,
      date: action === 'start' ? t.startBy : t.finishBy,
      finishBy: t.finishBy,
      late: t.late,
      setBy:
        earliest && t.boundBy && t.boundBy !== earliest.id
          ? names.get(t.boundBy)
          : undefined,
    });
  }

  for (const p of timeline.programs) {
    const name = names.get(p.programId) ?? p.programId;
    if (p.opensOn && p.opensOn >= timeline.today) {
      route.push({ kind: 'opens', date: p.opensOn, programId: p.programId, name });
    }
    if (p.deadline) {
      route.push({ kind: 'deadline', date: p.deadline, programId: p.programId, name });
    }
  }

  // 'YYYY-MM-DD' strings sort in date order. The sort is stable, so steps on the same day keep
  // the checklist's order.
  route.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind],
  );

  return {
    route,
    countedFrom: earliest && {
      name: names.get(earliest.id) ?? earliest.id,
      date: earliest.date,
    },
    undated,
    done,
    afterAdmission: timeline.afterAdmission.flatMap(
      (key) => viewStep(key) ?? [],
    ),
  };
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

// The API sends codes; the words are ours to choose.
export function conflictText(conflict: TimelineConflict): string {
  switch (conflict.code) {
    case 'known_time_exceeds_deadline':
      return `Even the steps with a known time do not fit: you are ${days(conflict.days ?? 0)} short`;
    case 'window_not_open_yet':
      return `Applications are not open yet. They open on ${formatDate(conflict.date ?? '')}`;
    case 'no_deadline_dates':
      return 'We have no closing date for this intake, so there is nothing to count back from';
    case 'duration_unknown': {
      const n = conflict.stepKeys?.length ?? 0;
      return `We don't know how long ${n} of the steps ${n === 1 ? 'takes' : 'take'}, so you may need to start earlier`;
    }
  }
}

// The events of the calendar file. One per dated step (on the day to act), one per deadline and
// one per opening still ahead. `origin` is this site's address, for the links in descriptions.
export function calendarEvents(
  view: TimelineView,
  today: string,
  intake: Intake,
  origin: string,
): CalendarEvent[] {
  const term = TERM_LABEL[intake].toLowerCase();
  const check = "Dates repeat every year. Check the university's website before you rely on one.";

  return view.route.flatMap((item): CalendarEvent[] => {
    switch (item.kind) {
      case 'today':
        return [];
      case 'opens':
        return [
          {
            uid: `opens-${item.programId}-${intake}@germany-assist`,
            date: item.date,
            summary: `Applications open: ${item.name}`,
            description: [
              `First day to apply for the ${term} semester.`,
              check,
              `Details and source: ${origin}/programs/${item.programId}`,
            ].join('\n'),
          },
        ];
      case 'deadline':
        return [
          {
            uid: `deadline-${item.programId}-${intake}@germany-assist`,
            date: item.date,
            summary: `Deadline: ${item.name}`,
            description: [
              `Last day to apply for the ${term} semester.`,
              check,
              `Details and source: ${origin}/programs/${item.programId}`,
            ].join('\n'),
          },
        ];
      case 'step': {
        // A step that should have started already goes on today: an event in the past is missed.
        const label = item.late
          ? 'Start now'
          : item.action === 'start'
            ? 'Start'
            : 'Finish by';
        const when =
          item.durationDays === null
            ? `Finish by ${formatDate(item.finishBy)}. We don't know how long this takes, so start earlier.`
            : `Takes up to ${days(item.durationDays)}. Finish by ${formatDate(item.finishBy)}.`;
        const source = item.content.source.url;
        return [
          {
            uid: `step-${item.key}-${intake}@germany-assist`,
            date: item.late ? today : item.date,
            summary: `${label}: ${item.content.title}${item.conditional ? ' (if it applies)' : ''}`,
            description: [
              ...(item.late
                ? [`This should have started on ${formatDate(item.date)}.`]
                : []),
              when,
              ...(item.conditional
                ? ['Only if it applies to you: check your checklist.']
                : []),
              `Details: ${origin}/checklist`,
              ...(source.startsWith('http') ? [`Source: ${source}`] : []),
              check,
            ].join('\n'),
          },
        ];
      }
    }
  });
}
