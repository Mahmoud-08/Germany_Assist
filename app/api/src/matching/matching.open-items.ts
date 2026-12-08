// What is still open on a program, and who has to act on it (item 0c a). A pure helper: no
// database, no clock. It only reads the reasons the engine already produced, so it can never
// change a program's status. It exists because "Partially eligible" mixes three different cases.
import { Reason, ReasonCode } from './matching.types';

// on_you         = you can add it to your profile, or get it (a grade, a GRE, a language test)
// ask_university = the program does not state it, so only the university can tell you
// read_it        = the program states it, but not in a form we can compare: read it yourself
export type OpenAction = 'on_you' | 'ask_university' | 'read_it';

export type OpenItems = Record<OpenAction, number>;

// A full Record on purpose: a new reason code does not compile until someone decides which case
// it is. null = the code is never "open" (met, not met, or a note the student reads anyway).
const ACTION_OF: Record<ReasonCode, OpenAction | null> = {
  not_stated: 'ask_university',
  not_required: null,
  not_listed: null,
  check_manually: 'read_it',
  mentioned_on_page: 'read_it',
  cannot_compare: 'read_it',
  no_certificate: 'on_you',
  moi_met: null,
  score_met: null,
  score_low: null,
  level_met: null,
  level_low: null,
  test_not_listed: 'read_it',
  section_minimums: 'read_it',
  exemption_possible: 'read_it',
  can_submit_later: null,
  degree_failed: null,
  grade_missing: 'on_you',
  grade_not_converted: 'on_you',
  gpa_met: null,
  gpa_too_low: null,
  gre_have: null,
  gre_missing: 'on_you',
  gre_unknown: 'on_you',
  field_accepted: null,
  field_not_accepted: null,
  field_unknown: 'on_you',
  field_board_decides: 'read_it',
  credits_not_checked: null,
};

// Only `unknown` reasons are open. A `check_yourself` note (degree credits) is not: it never
// holds a program back, so it is not something the student still has to resolve.
export function openItemsOf(reasons: Reason[]): OpenItems {
  const open: OpenItems = { on_you: 0, ask_university: 0, read_it: 0 };
  for (const reason of reasons) {
    if (reason.outcome !== 'unknown') continue;
    const action = ACTION_OF[reason.code];
    if (action) open[action] += 1;
  }
  return open;
}

// The things the student cannot fix alone. The sort uses it: programs with fewer of these first.
export function needsUniversity(open: OpenItems): number {
  return open.ask_university + open.read_it;
}
