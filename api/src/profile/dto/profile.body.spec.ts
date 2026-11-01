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

// The seven answers every profile must have. Tests change one thing at a time on top of it.
const BASE = {
  degree: 'Bachelor of Science (BSc)',
  fieldCategory: 'Computer Science',
  field: 'Computer Science (core)',
  university: 'cairo_university',
  graduationStatus: 'graduated',
  gradingSystem: 'gpa_4',
  gpa: 3,
  minPassGrade: 1,
};

// Same two steps the global ValidationPipe runs.
async function check(plain: Record<string, unknown>) {
  const errors = await validate(
    plainToInstance(ProfileBody, { ...BASE, ...plain }),
    {
      whitelist: true,
      forbidNonWhitelisted: true,
    },
  );
  return flatten(errors);
}

const year = new Date().getFullYear();

describe('ProfileBody', () => {
  it('accepts the seven required answers alone: the rest is optional', async () => {
    expect(await check({})).toEqual([]);
  });

  describe('field of study (two levels)', () => {
    // BASE has the specialty; these tests change the two field answers on top of it.
    const without = (plain: Record<string, unknown>) =>
      check({ field: undefined, ...plain });

    it('needs the category, but the specialty is optional', async () => {
      expect(await without({})).toEqual([]);
      expect((await without({ fieldCategory: undefined })).join()).toContain(
        'fieldCategory is required',
      );
    });

    it('only takes a category from the three allowed', async () => {
      const messages = await without({ fieldCategory: 'Medicine' });
      expect(messages.join()).toContain('fieldCategory must be one of');
    });

    it('takes a specialty that belongs to the category', async () => {
      expect(
        await check({
          fieldCategory: 'Engineering',
          field: 'Electrical Engineering',
        }),
      ).toEqual([]);
      expect(
        await check({
          fieldCategory: 'Computer Science',
          field: 'Artificial Intelligence',
        }),
      ).toEqual([]);
    });

    it('refuses a specialty from the other category, once', async () => {
      const messages = await check({
        fieldCategory: 'Computer Science',
        field: 'Civil Engineering',
      });
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain('is not a Computer Science specialty');
    });

    it('takes no specialty when the category is Other', async () => {
      expect(await without({ fieldCategory: 'Other' })).toEqual([]);
      const messages = await check({
        fieldCategory: 'Other',
        field: 'Civil Engineering',
      });
      expect(messages.join()).toContain('must be left empty');
    });
  });

  it('says which required answers are missing', async () => {
    const errors = await validate(plainToInstance(ProfileBody, {}), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const messages = flatten(errors).join();
    for (const name of [
      'degree',
      'fieldCategory',
      'university',
      'graduationStatus',
      'gradingSystem',
      'gpa',
    ]) {
      expect(messages).toContain(`${name} is required`);
    }
  });

  it('accepts a full valid profile', async () => {
    expect(
      await check({
        degree: 'Bachelor of Science (BSc)',
        fieldCategory: 'Computer Science',
        field: 'Computer Science (core)',
        university: 'cairo_university',
        graduationStatus: 'graduated',
        graduationDate: '2024-06-30',
        gradingSystem: 'gpa_4',
        gpa: 3.2,
        minPassGrade: 1,
        english: { test: 'ielts', score: 6.5, cefr: 'B2' },
        taughtInEnglish: 'yes',
        german: { test: 'goethe', cefr: 'A2' },
        greStatus: 'no',
        targetIntake: 'winter',
        preferences: { languageOfInstruction: 'english_only' },
      }),
    ).toEqual([]);
  });

  it('only takes a degree and a field from the fixed lists', async () => {
    const messages = await check({ degree: 'BSc', field: 'Computer Science' });
    expect(messages).toHaveLength(2);
    expect(messages.join()).toContain('degree must be one of');
    expect(messages.join()).toContain('field must be one of');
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
      taughtInEnglish: 'perhaps',
      gradingSystem: 'letters',
    });
    expect(messages).toHaveLength(5);
    expect(messages.join()).toContain('taughtInEnglish must be one of');
    expect(messages.join()).toContain('graduated, final_year');
    expect(messages.join()).toContain('winter, summer');
  });

  describe('gpa', () => {
    it('needs a grading system', async () => {
      expect(await check({ gradingSystem: undefined, gpa: 3 })).toContain(
        'gpa: gradingSystem is required when gpa is given',
      );
    });

    it('must fit the grading system', async () => {
      expect(await check({ gpa: 7 })).toEqual([
        'gpa: gpa must be between 0 and 4 for gpa_4',
      ]);
      expect(await check({ gpa: 3.5 })).toEqual([]);
    });

    it('accepts a grade already on the German scale (1.0 best, 4.0 worst pass, 5.0 fail)', async () => {
      expect(
        await check({
          gradingSystem: 'german',
          gpa: 1.7,
          minPassGrade: undefined,
        }),
      ).toEqual([]);
      expect(
        await check({
          gradingSystem: 'german',
          gpa: 0.5,
          minPassGrade: undefined,
        }),
      ).toEqual(['gpa: gpa must be between 1 and 5 for german']);
      expect(
        await check({
          gradingSystem: 'german',
          gpa: 5.5,
          minPassGrade: undefined,
        }),
      ).toHaveLength(1);
    });

    it('must be a number', async () => {
      expect(
        await check({ gradingSystem: 'gpa_4', gpa: 'high', minPassGrade: 1 }),
      ).toContain('gpa: gpa must be a number');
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

describe('ProfileBody university', () => {
  it('accepts a listed university and "other"', async () => {
    expect(await check({ university: 'cairo_university' })).toEqual([]);
    expect(await check({ university: 'other' })).toEqual([]);
  });

  it('rejects free text, so the saved value is always a key', async () => {
    const messages = await check({ university: 'Cairo University' });
    expect(messages).toEqual([
      'university: university must be one of the listed universities or other',
    ]);
  });
});

describe('ProfileBody minPassGrade', () => {
  it('accepts a pass mark inside the scale', async () => {
    expect(await check({ minPassGrade: 2 })).toEqual([]);
    expect(
      await check({ gradingSystem: 'gpa_4', gpa: 3, minPassGrade: 2 }),
    ).toEqual([]);
  });

  it('is required for gpa_4, because faculties pass at different marks', async () => {
    const message =
      'minPassGrade: minPassGrade is required (the lowest passing mark on your transcript)';
    expect(
      await check({ gradingSystem: 'gpa_4', gpa: 3, minPassGrade: undefined }),
    ).toContain(message);
  });

  it('is not needed for the german scale', async () => {
    expect(
      await check({ gradingSystem: 'german', gpa: 2, minPassGrade: undefined }),
    ).toEqual([]);
  });

  it('rejects a pass mark at or above the best grade', async () => {
    const messages = await check({ minPassGrade: 100 });
    expect(messages.join()).toContain('minPassGrade must be at least');
  });

  it('rejects a pass mark for the german system', async () => {
    const messages = await check({
      gradingSystem: 'german',
      gpa: 2,
      minPassGrade: 4,
    });
    expect(messages.join()).toContain('not used with the german');
  });
});
