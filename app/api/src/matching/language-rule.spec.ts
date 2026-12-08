import { checkLanguage } from './language-rule';

// Rows shaped like the real ones in app/api/prisma/seed/programs.ts.
const ielts6 = {
  cefr: 'B2',
  accepted: [{ test: 'IELTS Academic', overall: 6 }],
};

describe('checkLanguage', () => {
  describe('before any comparison', () => {
    it('cannot compare a row that is not in the expected shape', () => {
      const v = checkLanguage('english', { cefr: 'Z9' }, { test: 'ielts' });
      expect(v).toMatchObject({ outcome: 'unknown', code: 'cannot_compare' });
      expect(checkLanguage('english', 'B2', { test: 'ielts' }).code).toBe(
        'cannot_compare',
      );
    });

    it('is unknown when the student has no test for this language', () => {
      expect(checkLanguage('english', ielts6, undefined)).toMatchObject({
        outcome: 'unknown',
        code: 'no_certificate',
      });
    });
  });

  describe('score against score', () => {
    it('meets the program when the score is exactly what it asks', () => {
      expect(
        checkLanguage('english', ielts6, { test: 'ielts', score: 6 }),
      ).toMatchObject({
        outcome: 'met',
        code: 'score_met',
        values: { required: 6, yours: 6 },
      });
    });

    it('fails by half a step and says both numbers', () => {
      const v = checkLanguage('english', ielts6, { test: 'ielts', score: 5.5 });
      expect(v).toMatchObject({
        outcome: 'not_met',
        code: 'score_low',
        values: { required: 6, yours: 5.5 },
      });
      expect(v.message).toContain('IELTS Academic 6');
      expect(v.message).toContain('5.5');
    });

    it('decides by the score even when the level would pass', () => {
      expect(
        checkLanguage('english', ielts6, {
          test: 'ielts',
          score: 5.5,
          cefr: 'C1',
        }).code,
      ).toBe('score_low');
    });

    it('works for German tests too (TestDaF)', () => {
      const row = { cefr: 'B2', accepted: [{ test: 'TestDaF', overall: 4 }] };
      expect(
        checkLanguage('german', row, { test: 'testdaf', score: 4 }).outcome,
      ).toBe('met');
      expect(
        checkLanguage('german', row, { test: 'testdaf', score: 3 }).outcome,
      ).toBe('not_met');
    });

    it('is unknown when the program also sets a minimum per section', () => {
      const row = {
        cefr: 'B2',
        accepted: [
          {
            test: 'TOEFL iBT (before 2026)',
            overall: 79,
            sections: { reading: 19, listening: 20 },
          },
        ],
      };
      expect(
        checkLanguage('english', row, { test: 'toefl_ibt', score: 80 }),
      ).toMatchObject({ outcome: 'unknown', code: 'section_minimums' });
      // too low overall is still a fail: the sections cannot rescue it
      expect(
        checkLanguage('english', row, { test: 'toefl_ibt', score: 70 }).code,
      ).toBe('score_low');
    });

    it('never compares a TOEFL score with the new 2026 scale', () => {
      const row = {
        cefr: 'B2',
        accepted: [{ test: 'TOEFL iBT (since 2026)', overall: 4 }],
      };
      expect(
        checkLanguage('english', row, { test: 'toefl_ibt', score: 100 }),
      ).toMatchObject({ outcome: 'unknown', code: 'cannot_compare' });
    });

    it('does not use a score for a test the program does not list', () => {
      expect(
        checkLanguage('english', ielts6, { test: 'toefl_ibt', score: 100 }),
      ).toMatchObject({ outcome: 'unknown', code: 'cannot_compare' });
    });
  });

  describe('level against level', () => {
    const goetheA2 = {
      cefr: 'A2',
      accepted: [{ test: 'Goethe-Zertifikat', level: 'A2' }],
    };

    it('meets the program when the level is high enough and the test is listed', () => {
      expect(
        checkLanguage('german', goetheA2, { test: 'goethe', cefr: 'B1' }),
      ).toMatchObject({
        outcome: 'met',
        code: 'level_met',
        values: { required: 'A2', yours: 'B1' },
      });
    });

    it('fails when the level is below the required one', () => {
      expect(
        checkLanguage('german', goetheA2, { test: 'goethe', cefr: 'A1' }),
      ).toMatchObject({ outcome: 'not_met', code: 'level_low' });
    });

    it('is unknown when the level is high enough but the test is not on the list', () => {
      expect(
        checkLanguage('german', goetheA2, { test: 'telc', cefr: 'B1' }),
      ).toMatchObject({ outcome: 'unknown', code: 'test_not_listed' });
      expect(
        checkLanguage('german', goetheA2, { test: 'other', cefr: 'B1' }).code,
      ).toBe('test_not_listed');
    });

    it('accepts any test when the program lists none', () => {
      expect(
        checkLanguage('english', { cefr: 'B2' }, { test: 'other', cefr: 'B2' }),
      ).toMatchObject({ outcome: 'met', code: 'level_met' });
    });

    it('lets a score the program does not list fall back to the level', () => {
      expect(
        checkLanguage('english', ielts6, {
          test: 'toefl_ibt',
          score: 100,
          cefr: 'C1',
        }).code,
      ).toBe('test_not_listed');
    });

    it('cannot compare a test with no score and no level', () => {
      expect(checkLanguage('english', ielts6, { test: 'ielts' }).code).toBe(
        'cannot_compare',
      );
    });
  });

  describe('exemptions', () => {
    const withExemption = { ...ielts6, exemptions: 'see the course website' };

    it('turns a failed test into unknown, but keeps the numbers', () => {
      const v = checkLanguage('english', withExemption, {
        test: 'ielts',
        score: 5.5,
      });
      expect(v).toMatchObject({
        outcome: 'unknown',
        code: 'exemption_possible',
        values: { required: 6, yours: 5.5 },
      });
      expect(v.message).toContain('Needs IELTS Academic 6');
      expect(v.message).toContain('exemptions');
    });

    it('also softens a failed level', () => {
      expect(
        checkLanguage(
          'english',
          { cefr: 'C1', exemptions: 'see the course website' },
          { test: 'other', cefr: 'B2' },
        ).code,
      ).toBe('exemption_possible');
    });

    it('does not change a pass', () => {
      expect(
        checkLanguage('english', withExemption, { test: 'ielts', score: 7 })
          .outcome,
      ).toBe('met');
    });
  });

  describe('medium of instruction (MOI) letter', () => {
    const moiRow = { ...ielts6, moiAccepted: true };

    it('is met without any test when the program accepts it and the bachelor was taught in English', () => {
      expect(checkLanguage('english', moiRow, undefined, 'yes')).toMatchObject({
        outcome: 'met',
        code: 'moi_met',
      });
    });

    it('is met even when the test the student has is too low', () => {
      expect(
        checkLanguage('english', moiRow, { test: 'ielts', score: 5 }, 'yes')
          .code,
      ).toBe('moi_met');
    });

    it('still shows the test as the reason when the test passes', () => {
      expect(
        checkLanguage('english', moiRow, { test: 'ielts', score: 7 }, 'yes')
          .code,
      ).toBe('score_met');
    });

    it('does nothing when the program does not accept it', () => {
      expect(checkLanguage('english', ielts6, undefined, 'yes')).toMatchObject({
        outcome: 'unknown',
        code: 'no_certificate',
      });
      expect(
        checkLanguage(
          'english',
          { ...ielts6, moiAccepted: false },
          { test: 'ielts', score: 5 },
          'yes',
        ).code,
      ).toBe('score_low');
    });

    it('asks the student when they have no test and have not said if the bachelor was taught in English', () => {
      for (const moi of [undefined, 'unknown'] as const) {
        const v = checkLanguage('english', moiRow, undefined, moi);
        expect(v).toMatchObject({ outcome: 'unknown', code: 'no_certificate' });
        expect(v.message).toContain('taught in English');
      }
    });

    it('does not mention the letter when the student said it was not taught in English', () => {
      const v = checkLanguage('english', moiRow, undefined, 'no');
      expect(v.code).toBe('no_certificate');
      expect(v.message).not.toContain('taught in English');
    });

    it('makes a failed test unknown, not a no, until the student says it was not taught in English', () => {
      const low = { test: 'ielts', score: 5.5 };
      const v = checkLanguage('english', moiRow, low, undefined);
      expect(v).toMatchObject({
        outcome: 'unknown',
        code: 'exemption_possible',
        values: { required: 6, yours: 5.5 },
      });
      expect(v.message).toContain('taught in English');
      expect(checkLanguage('english', moiRow, low, 'no')).toMatchObject({
        outcome: 'not_met',
        code: 'score_low',
      });
    });

    it('is only for English: a German row ignores it', () => {
      expect(
        checkLanguage(
          'german',
          { cefr: 'A2', moiAccepted: true },
          undefined,
          'yes',
        ).code,
      ).toBe('no_certificate');
    });
  });
});

// GM-26b: a row the student may satisfy after admission (OTH: German A2 by the end of the first year).
describe('checkLanguage with submitLater', () => {
  const a2Later = {
    cefr: 'A2',
    submitLater: true,
    submitLaterNote: 'by the end of the first year at the latest',
  };

  it('is met with the note when the student has no German test', () => {
    const v = checkLanguage('german', a2Later, undefined);
    expect(v).toMatchObject({ outcome: 'met', code: 'can_submit_later' });
    expect(v.message).toContain('German level A2 is needed');
    expect(v.message).toContain('by the end of the first year at the latest');
  });

  it('is still met, and shows the student result, when the level is too low', () => {
    const v = checkLanguage('german', a2Later, { test: 'goethe', cefr: 'A1' });
    expect(v).toMatchObject({
      outcome: 'met',
      code: 'can_submit_later',
      values: { required: 'A2', yours: 'A1' },
    });
    expect(v.message).toContain('Needs German level A2, you have A1.');
  });

  it('shows the real result when the student already has a passing level', () => {
    expect(
      checkLanguage('german', a2Later, { test: 'goethe', cefr: 'B1' }),
    ).toMatchObject({ outcome: 'met', code: 'level_met' });
  });

  it('falls back to a general note when the row gives none', () => {
    const v = checkLanguage(
      'german',
      { cefr: 'A2', submitLater: true },
      undefined,
    );
    expect(v.code).toBe('can_submit_later');
    expect(v.message).toContain('after you are admitted');
  });

  it('works for an English row too, and the MOI letter still wins where it applies', () => {
    const english = { ...ielts6, submitLater: true, moiAccepted: true };
    expect(checkLanguage('english', english, undefined)).toMatchObject({
      code: 'can_submit_later',
    });
    expect(checkLanguage('english', english, undefined, 'yes').code).toBe(
      'moi_met',
    );
  });

  it('does nothing for a row without the flag, or with it set to false', () => {
    expect(checkLanguage('german', { cefr: 'A2' }, undefined).code).toBe(
      'no_certificate',
    );
    expect(
      checkLanguage('german', { cefr: 'A2', submitLater: false }, undefined)
        .code,
    ).toBe('no_certificate');
  });
});
