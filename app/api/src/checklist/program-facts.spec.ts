import { ProgramFactsRow, toChecklistProgram } from './program-facts';

const row = (extra: Partial<ProgramFactsRow> = {}): ProgramFactsRow => ({
  id: 'p1',
  name: 'Program 1',
  deadlines: [],
  requirements: [],
  ...extra,
});

describe('toChecklistProgram', () => {
  describe('route', () => {
    it('uses the non_eu row, not the eu row', () => {
      const p = toChecklistProgram(
        row({
          deadlines: [
            { applicantGroup: 'eu', applicationRoute: 'direct' },
            { applicantGroup: 'non_eu', applicationRoute: 'uni_assist' },
          ],
        }),
      );
      expect(p.route).toBe('uni_assist');
    });

    it('falls back to the all row when there is no non_eu row', () => {
      const p = toChecklistProgram(
        row({
          deadlines: [{ applicantGroup: 'all', applicationRoute: 'direct' }],
        }),
      );
      expect(p.route).toBe('direct');
    });

    it('ignores the all row when a non_eu row exists', () => {
      const p = toChecklistProgram(
        row({
          deadlines: [
            { applicantGroup: 'all', applicationRoute: 'direct' },
            { applicantGroup: 'non_eu', applicationRoute: 'uni_assist' },
          ],
        }),
      );
      expect(p.route).toBe('uni_assist');
    });

    it('is uni_assist when any intake uses it', () => {
      const p = toChecklistProgram(
        row({
          deadlines: [
            { applicantGroup: 'non_eu', applicationRoute: 'direct' },
            { applicantGroup: 'non_eu', applicationRoute: 'uni_assist' },
          ],
        }),
      );
      expect(p.route).toBe('uni_assist');
    });

    it('is unknown when intakes disagree between direct and unknown', () => {
      const p = toChecklistProgram(
        row({
          deadlines: [
            { applicantGroup: 'non_eu', applicationRoute: 'direct' },
            { applicantGroup: 'non_eu', applicationRoute: 'unknown' },
          ],
        }),
      );
      expect(p.route).toBe('unknown');
    });

    it('is unknown with no deadline rows or only eu rows', () => {
      expect(toChecklistProgram(row()).route).toBe('unknown');
      expect(
        toChecklistProgram(
          row({
            deadlines: [{ applicantGroup: 'eu', applicationRoute: 'direct' }],
          }),
        ).route,
      ).toBe('unknown');
    });
  });

  describe('requiresLanguageTest', () => {
    it('is true with no language requirement rows (never looked is not "no")', () => {
      expect(toChecklistProgram(row()).requiresLanguageTest).toBe(true);
    });

    it('is true for yes or unknown', () => {
      for (const status of ['yes', 'unknown'] as const) {
        const p = toChecklistProgram(
          row({ requirements: [{ type: 'english_level', status }] }),
        );
        expect(p.requiresLanguageTest).toBe(true);
      }
    });

    it('is false only when every language row says no', () => {
      const p = toChecklistProgram(
        row({
          requirements: [
            { type: 'english_level', status: 'no' },
            { type: 'german_level', status: 'no' },
          ],
        }),
      );
      expect(p.requiresLanguageTest).toBe(false);
    });

    it('is true when one language row says no and the other says yes', () => {
      const p = toChecklistProgram(
        row({
          requirements: [
            { type: 'english_level', status: 'yes' },
            { type: 'german_level', status: 'no' },
          ],
        }),
      );
      expect(p.requiresLanguageTest).toBe(true);
    });

    it('is false with no language rows when the full requirement list was read', () => {
      const p = toChecklistProgram(
        row({ requirementsCheckedAt: new Date('2026-10-30') }),
      );
      expect(p.requiresLanguageTest).toBe(false);
    });

    it('is still true on a fully checked program that lists a language level', () => {
      const p = toChecklistProgram(
        row({
          requirements: [{ type: 'german_level', status: 'yes' }],
          requirementsCheckedAt: new Date('2026-10-30'),
        }),
      );
      expect(p.requiresLanguageTest).toBe(true);
    });

    it('ignores other requirement types', () => {
      const p = toChecklistProgram(
        row({ requirements: [{ type: 'gpa', status: 'no' }] }),
      );
      expect(p.requiresLanguageTest).toBe(true);
    });
  });
});
