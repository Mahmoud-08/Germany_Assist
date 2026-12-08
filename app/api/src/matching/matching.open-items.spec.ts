import { needsUniversity, openItemsOf } from './matching.open-items';
import { Outcome, Reason, ReasonCode } from './matching.types';

const reason = (code: ReasonCode, outcome: Outcome = 'unknown'): Reason => ({
  rule: 'gre',
  outcome,
  code,
  message: code,
});

describe('openItemsOf', () => {
  it('has nothing open when there are no reasons', () => {
    expect(openItemsOf([])).toEqual({
      on_you: 0,
      ask_university: 0,
      read_it: 0,
    });
  });

  it('puts what the student can add or get under on_you', () => {
    const open = openItemsOf([
      reason('grade_missing'),
      reason('grade_not_converted'),
      reason('gre_unknown'),
      reason('gre_missing'),
      reason('field_unknown'),
      reason('no_certificate'),
    ]);
    expect(open).toEqual({ on_you: 6, ask_university: 0, read_it: 0 });
  });

  it('puts a requirement the program does not state under ask_university', () => {
    expect(openItemsOf([reason('not_stated')])).toEqual({
      on_you: 0,
      ask_university: 1,
      read_it: 0,
    });
  });

  it('puts what we cannot compare under read_it', () => {
    const open = openItemsOf([
      reason('check_manually'),
      reason('cannot_compare'),
      reason('mentioned_on_page'),
      reason('field_board_decides'),
      reason('section_minimums'),
      reason('test_not_listed'),
      reason('exemption_possible'),
    ]);
    expect(open).toEqual({ on_you: 0, ask_university: 0, read_it: 7 });
  });

  it('counts only unknown reasons: met, not met and check_yourself are not open', () => {
    const open = openItemsOf([
      reason('score_met', 'met'),
      reason('gpa_too_low', 'not_met'),
      reason('credits_not_checked', 'check_yourself'),
      reason('not_stated'),
    ]);
    expect(open).toEqual({ on_you: 0, ask_university: 1, read_it: 0 });
  });

  it('counts every open reason, also two of the same case', () => {
    const open = openItemsOf([reason('not_stated'), reason('not_stated')]);
    expect(open.ask_university).toBe(2);
  });
});

describe('needsUniversity', () => {
  it('adds the cases the student cannot fix alone', () => {
    expect(needsUniversity({ on_you: 5, ask_university: 2, read_it: 1 })).toBe(
      3,
    );
  });
});
