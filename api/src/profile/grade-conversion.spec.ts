import { convertToGermanGrade } from './grade-conversion';

type System = 'gpa_4' | 'german';

// The pass mark is always given by the student, so every call passes one (except german).
const grade = (system: System, g: number, minPass?: number) =>
  convertToGermanGrade({ system, grade: g, minPass }).germanGrade;

describe('convertToGermanGrade', () => {
  describe('gpa_4 (pass mark 1.0 given)', () => {
    it('maps 4.0 to 1.0, 1.0 to 4.0 and 3.0 to 2.0', () => {
      expect(grade('gpa_4', 4, 1)).toBe(1);
      expect(grade('gpa_4', 1, 1)).toBe(4);
      expect(grade('gpa_4', 3, 1)).toBe(2);
    });

    it('converts 2.5 to 2.5 and 3.7 to 1.3', () => {
      expect(grade('gpa_4', 2.5, 1)).toBe(2.5); // exact half: float noise must not drop to 2.4
      expect(grade('gpa_4', 3.7, 1)).toBe(1.3);
    });

    it('cuts after one decimal instead of rounding', () => {
      // 1 + 3 * 0.1 / 3 = 1.1 ; 1 + 3 * 0.35 / 3 = 1.35 -> 1.3 (not 1.4)
      expect(grade('gpa_4', 3.9, 1)).toBe(1.1);
      expect(grade('gpa_4', 3.65, 1)).toBe(1.3);
    });

    it('changes with the pass mark (2.0 instead of 1.0)', () => {
      // 1 + 3 * 1 / 2 = 2.5
      expect(
        convertToGermanGrade({ system: 'gpa_4', grade: 3, minPass: 2 }),
      ).toMatchObject({ germanGrade: 2.5, nmin: 2, minPassSource: 'student' });
    });
  });

  describe('the pass mark', () => {
    it('is needed: no grade without it, and that is not a fail', () => {
      expect(grade('gpa_4', 3)).toBeNull();
      expect(convertToGermanGrade({ system: 'gpa_4', grade: 3 })).toMatchObject(
        { failed: false },
      );
    });

    it('gives no German grade below the pass mark', () => {
      const result = convertToGermanGrade({
        system: 'gpa_4',
        grade: 1.5,
        minPass: 2,
      });
      expect(result.germanGrade).toBeNull();
      expect(result).toMatchObject({ failed: true });
      expect(result).toHaveProperty('reason');
    });

    it('refuses a pass mark that is not below the best grade', () => {
      expect(grade('gpa_4', 4, 4)).toBeNull();
    });
  });

  describe('german', () => {
    it('passes a German grade through unchanged', () => {
      expect(
        convertToGermanGrade({ system: 'german', grade: 1.7 }),
      ).toMatchObject({ germanGrade: 1.7, minPassSource: 'not_needed' });
    });

    it('says a grade above 4.0 is a fail', () => {
      expect(grade('german', 4.5)).toBeNull();
      expect(
        convertToGermanGrade({ system: 'german', grade: 4.5 }),
      ).toMatchObject({ failed: true });
    });
  });
});
