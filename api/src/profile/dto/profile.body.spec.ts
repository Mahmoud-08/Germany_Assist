import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { ValidationError, validate } from 'class-validator';
import { ProfileBody } from './profile.body';

// Nested errors (english.score) sit in `children`, so walk down and join the path.
function flatten(errors: ValidationError[], path = ''): string[] {
  return errors.flatMap((e) => {
    const here = path ? `${path}.${e.property}` : e.property;
    return [
      ...Object.values(e.constraints ?? {}).map((m) => `${here}: ${m}`),
      ...flatten(e.children ?? [], here),
    ];
  });
}

// Same two steps the global ValidationPipe runs.
async function check(plain: Record<string, unknown>) {
  const errors = await validate(plainToInstance(ProfileBody, plain), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return flatten(errors);
}

const year = new Date().getFullYear();

describe('ProfileBody', () => {
  it('accepts an empty profile: every fact is optional', async () => {
    expect(await check({})).toEqual([]);
  });

  it('accepts a full valid profile', async () => {
    expect(
      await check({
        degree: 'Bachelor',
        field: 'Computer Science',
        university: 'Cairo University',
        graduationStatus: 'graduated',
        graduationDate: '2024-06-30',
        gradingSystem: 'gpa_4',
        gpa: 3.2,
        english: { test: 'ielts', score: 6.5, cefr: 'B2' },
        german: { test: 'goethe', cefr: 'A2' },
        greStatus: 'no',
        targetIntake: 'winter',
        preferences: { languageOfInstruction: 'english_only' },
      }),
    ).toEqual([]);
  });

  it('rejects fields we do not know', async () => {
    const messages = await check({ nickname: 'Sam' });
    expect(messages.join()).toContain('nickname');
  });

  it('rejects bad enum values with the allowed list', async () => {
    const messages = await check({
      graduationStatus: 'dropped_out',
      targetIntake: 'spring',
      greStatus: 'maybe',
      gradingSystem: 'letters',
    });
    expect(messages).toHaveLength(4);
    expect(messages.join()).toContain('graduated, final_year');
    expect(messages.join()).toContain('winter, summer');
  });

  describe('gpa', () => {
    it('needs a grading system', async () => {
      expect(await check({ gpa: 3 })).toEqual([
        'gpa: gradingSystem is required when gpa is given',
      ]);
    });

    it('must fit the grading system', async () => {
      expect(await check({ gradingSystem: 'gpa_4', gpa: 7 })).toEqual([
        'gpa: gpa must be between 0 and 4 for gpa_4',
      ]);
      expect(
        await check({ gradingSystem: 'percentage', gpa: 101 }),
      ).toHaveLength(1);
      expect(await check({ gradingSystem: 'percentage', gpa: 75 })).toEqual([]);
    });

    it('accepts a grade already on the German scale (1.0 best, 4.0 worst pass, 5.0 fail)', async () => {
      expect(await check({ gradingSystem: 'german', gpa: 1.7 })).toEqual([]);
      expect(await check({ gradingSystem: 'german', gpa: 0.5 })).toEqual([
        'gpa: gpa must be between 1 and 5 for german',
      ]);
      expect(await check({ gradingSystem: 'german', gpa: 5.5 })).toHaveLength(
        1,
      );
    });

    it('must be a number', async () => {
      expect(await check({ gradingSystem: 'gpa_4', gpa: 'high' })).toContain(
        'gpa: gpa must be a number',
      );
    });
  });

  describe('graduation date', () => {
    it('must look like YYYY-MM-DD', async () => {
      expect(await check({ graduationDate: '30/06/2024' })).toEqual([
        'graduationDate: graduationDate must look like YYYY-MM-DD',
      ]);
    });

    it('cannot be in the future for a graduate', async () => {
      const messages = await check({
        graduationStatus: 'graduated',
        graduationDate: `${year + 2}-01-01`,
      });
      expect(messages.join()).toContain('is in the future');
    });

    it('cannot be in the past for a final-year student', async () => {
      const messages = await check({
        graduationStatus: 'final_year',
        graduationDate: `${year - 2}-01-01`,
      });
      expect(messages.join()).toContain('is in the past');
    });

    it('is accepted for a final-year student next year', async () => {
      expect(
        await check({
          graduationStatus: 'final_year',
          graduationDate: `${year + 1}-06-30`,
        }),
      ).toEqual([]);
    });
  });

  describe('language certificates', () => {
    it('rejects an unknown test', async () => {
      const messages = await check({ english: { test: 'duolingo' } });
      expect(messages.join()).toContain('english test must be one of');
    });

    it('rejects an IELTS score off the scale', async () => {
      expect(
        await check({ english: { test: 'ielts', score: 11 } }),
      ).toHaveLength(1);
      expect(
        await check({ english: { test: 'ielts', score: 6.25 } }),
      ).toHaveLength(1);
      expect(await check({ english: { test: 'ielts', score: 6.5 } })).toEqual(
        [],
      );
    });

    it('checks TOEFL and TestDaF on their own scales', async () => {
      expect(
        await check({ english: { test: 'toefl_ibt', score: 121 } }),
      ).toHaveLength(1);
      expect(await check({ german: { test: 'testdaf', score: 4 } })).toEqual(
        [],
      );
      expect(
        await check({ german: { test: 'testdaf', score: 6 } }),
      ).toHaveLength(1);
    });

    it('does not take a score for a test that has none', async () => {
      const messages = await check({ german: { test: 'goethe', score: 80 } });
      expect(messages.join()).toContain('give the CEFR level instead');
    });

    it('rejects a bad CEFR level', async () => {
      const messages = await check({ german: { test: 'goethe', cefr: 'D1' } });
      expect(messages.join()).toContain('cefr must be one of');
    });

    it('needs the test name when a certificate is given', async () => {
      expect(await check({ english: { cefr: 'B2' } })).toHaveLength(1);
    });
  });

  it('rejects an unknown language-of-instruction preference', async () => {
    const messages = await check({
      preferences: { languageOfInstruction: 'french' },
    });
    expect(messages.join()).toContain('languageOfInstruction must be one of');
  });
});
