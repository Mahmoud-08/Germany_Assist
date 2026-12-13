import {
  profileToData,
  rowToProfile,
  type ProfileData,
  type ProfileRow,
} from './profile.mapper';

// What the database hands back for what profileToData wrote: gpa and minPassGrade come as Prisma
// Decimal objects (here a stand-in with toString), the rest as written.
function asRow(data: ProfileData): ProfileRow {
  return {
    ...data,
    gpa: data.gpa === null ? null : { toString: () => String(data.gpa) },
    minPassGrade:
      data.minPassGrade === null
        ? null
        : { toString: () => String(data.minPassGrade) },
  };
}

const roundTrip = (body: object) => rowToProfile(asRow(profileToData(body)));

const FULL = {
  degree: 'Bachelor of Science (BSc)',
  fieldCategory: 'Computer Science',
  field: 'Computer Science (core)',
  university: 'cairo_university',
  graduationStatus: 'graduated',
  graduationDate: '2024-07-15',
  gradingSystem: 'gpa_4',
  gpa: 3.25,
  minPassGrade: 1,
  english: { test: 'ielts', score: 6.5, cefr: 'B2' },
  taughtInEnglish: 'yes',
  german: { test: 'goethe', cefr: 'A2' },
  greStatus: 'no',
  targetIntake: 'winter',
  preferences: { languageOfInstruction: 'english_only' },
};

describe('profile mapper', () => {
  it('gives back exactly what was saved (every answer filled in)', () => {
    expect(roundTrip(FULL)).toEqual(FULL);
  });

  it('gives back an empty profile for an empty one', () => {
    expect(roundTrip({})).toEqual({});
  });

  it('keeps "not answered" apart from "unknown" (greStatus)', () => {
    expect(roundTrip({ degree: 'x' })).not.toHaveProperty('greStatus');
    expect(roundTrip({ greStatus: 'unknown' })).toEqual({
      greStatus: 'unknown',
    });
  });

  it('keeps a language test that has only a level, or only a score', () => {
    expect(roundTrip({ english: { test: 'toefl_ibt', score: 90 } })).toEqual({
      english: { test: 'toefl_ibt', score: 90 },
    });
    expect(roundTrip({ german: { test: 'telc', cefr: 'B1' } })).toEqual({
      german: { test: 'telc', cefr: 'B1' },
    });
  });

  it('returns numbers, not Decimal objects, and the date as YYYY-MM-DD', () => {
    const out = roundTrip({
      gpa: 2.5,
      minPassGrade: 1.7,
      graduationDate: '2025-01-31',
    });
    expect(out.gpa).toBe(2.5);
    expect(out.minPassGrade).toBe(1.7);
    expect(out.graduationDate).toBe('2025-01-31');
  });

  it('writes every column on every save, so a removed answer is cleared', () => {
    const data = profileToData({});
    expect(Object.keys(data).sort()).toEqual(
      [
        'certificates',
        'degree',
        'field',
        'fieldCategory',
        'gpa',
        'graduationDate',
        'graduationStatus',
        'gradingSystem',
        'greStatus',
        'minPassGrade',
        'preferences',
        'targetIntake',
        'taughtInEnglish',
        'university',
      ].sort(),
    );
    expect(data.field).toBeNull();
    expect(data.certificates).toEqual({});
  });

  it('survives odd JSON in the certificate and preference columns', () => {
    const row = asRow(profileToData({}));
    row.certificates = { english: 'ielts', german: { test: 5 } };
    row.preferences = [1, 2];
    expect(rowToProfile(row)).toEqual({});
    row.certificates = null;
    row.preferences = null;
    expect(rowToProfile(row)).toEqual({});
  });
});
