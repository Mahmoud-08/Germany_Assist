import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CS_SPECIALTIES } from '../programs/taxonomy';
import { ParsedRequirement } from './daad.parser';
import {
  applyReading,
  checkReading,
  hashAdmissionText,
  loadReadings,
  Reading,
} from './daad.reading';
import { parsedProgram } from './daad.testing';

const TEXT =
  "Bachelor's degree in mechanical engineering or a related field with at least 180 ECTS credits (usually 210 ECTS). " +
  'The final grade must be 2.5 or better according to the German grading system. ' +
  'A GRE General Test is required for applicants with a degree from outside the EU. ' +
  'Suitable applicants are invited to an online interview.';

// What the parser stores today for TEXT: the "check manually" degree row and two mention rows.
const PARSER_ROWS: ParsedRequirement[] = [
  {
    type: 'english_level',
    status: 'yes',
    isCheckable: true,
    value: { cefr: 'B2' },
    quote: 'English B2',
  },
  {
    type: 'academic_background',
    status: 'yes',
    isCheckable: false,
    quote: TEXT.slice(0, 100),
  },
  {
    type: 'gpa',
    status: 'unknown',
    isCheckable: false,
    value: { mentionedOnPage: true },
    quote: 'The final grade must be 2.5 or better',
  },
];

const program = (text: string | null = TEXT) =>
  parsedProgram({ admissionText: text, requirements: PARSER_ROWS });

const reading = (change: Partial<Reading> = {}): Reading => ({
  daadRef: 1,
  admissionTextHash: hashAdmissionText(TEXT),
  readBy: 'test',
  readAt: '2026-12-07',
  grade: {
    status: 'yes',
    quote: 'The final grade must be 2.5 or better',
    asWritten: '2.5 or better (German scale)',
    worstAllowedGermanGrade: 2.5,
  },
  gre: {
    status: 'yes',
    quote:
      'A GRE General Test is required for applicants with a degree from outside the EU.',
    strength: 'required',
  },
  degreeField: {
    quote: "Bachelor's degree in mechanical engineering or a related field",
    fieldsAsWritten: ['mechanical engineering'],
    acceptedFields: ['Mechanical Engineering'],
    listIsExhaustive: false,
    boardDecides: false,
  },
  ects: {
    quote: 'at least 180 ECTS credits (usually 210 ECTS)',
    minimumEcts: 180,
    usualEcts: 210,
  },
  admissionTests: [
    {
      status: 'yes',
      quote: 'Suitable applicants are invited to an online interview.',
      kind: 'interview',
      mode: 'online',
      dateNote: null,
    },
  ],
  note: null,
  ...change,
});

const rowsOf = (r: Reading) => applyReading(program(), r);
const byType = (rows: ParsedRequirement[], type: ParsedRequirement['type']) =>
  rows.filter((r) => r.type === type);

describe('applyReading', () => {
  it('changes nothing without a reading', () => {
    const p = program();
    expect(applyReading(p, undefined)).toEqual({
      parsed: p,
      state: 'none',
      errors: [],
    });
  });

  it('replaces the grade, GRE, degree and test rows and keeps the language rows', () => {
    const { parsed, state } = rowsOf(reading());
    expect(state).toBe('applied');
    const rows = parsed.requirements;
    expect(byType(rows, 'english_level')).toEqual([PARSER_ROWS[0]]);
    expect(byType(rows, 'gpa')).toEqual([
      {
        type: 'gpa',
        status: 'yes',
        isCheckable: true,
        value: {
          worstAllowedGermanGrade: 2.5,
          asWritten: '2.5 or better (German scale)',
        },
        quote: 'The final grade must be 2.5 or better',
      },
    ]);
    expect(byType(rows, 'gre')).toMatchObject([
      { status: 'yes', isCheckable: true, value: { strength: 'required' } },
    ]);
    expect(byType(rows, 'admission_test')).toMatchObject([
      {
        status: 'yes',
        value: { kind: 'interview', mode: 'online', date: null },
      },
    ]);
  });

  it('stores the field row and the credits row, and drops the general degree row', () => {
    const rows = byType(
      rowsOf(reading()).parsed.requirements,
      'academic_background',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      status: 'yes',
      isCheckable: true,
      value: { acceptedFields: ['Mechanical Engineering'] },
    });
    expect(rows[1]).toMatchObject({
      isCheckable: false,
      value: { kind: 'ects', minimumEcts: 180, usualEcts: 210 },
    });
  });

  it('an open list always lets the board decide, so a degree not named is never "Not met"', () => {
    const rows = rowsOf(reading()).parsed.requirements;
    expect(
      rows.find((r) => r.type === 'academic_background')?.value,
    ).toMatchObject({
      listIsExhaustive: false,
      boardDecides: true,
    });
  });

  it('a closed list keeps boardDecides as read', () => {
    const r = reading();
    r.degreeField = { ...r.degreeField!, listIsExhaustive: true };
    const rows = rowsOf(r).parsed.requirements;
    expect(
      rows.find((x) => x.type === 'academic_background')?.value,
    ).toMatchObject({
      boardDecides: false,
    });
  });

  it('@cs stands for every CS specialty', () => {
    const r = reading();
    r.degreeField = { ...r.degreeField!, acceptedFields: ['@cs'] };
    const value = rowsOf(r).parsed.requirements.find(
      (x) => x.type === 'academic_background',
    )?.value as { acceptedFields: string[] };
    expect(value.acceptedFields).toEqual(CS_SPECIALTIES);
  });

  it('a field nobody can map stays "check manually"', () => {
    const r = reading();
    r.degreeField = { ...r.degreeField!, acceptedFields: [] };
    expect(
      rowsOf(r).parsed.requirements.find(
        (x) => x.type === 'academic_background',
      ),
    ).toMatchObject({ status: 'yes', isCheckable: false });
  });

  it('no field named keeps the parser\'s general degree row (never "no")', () => {
    const rows = rowsOf(reading({ degreeField: null, ects: null })).parsed
      .requirements;
    expect(byType(rows, 'academic_background')).toEqual([PARSER_ROWS[1]]);
  });

  it('a grade in other words is a requirement we cannot check', () => {
    const r = reading({
      grade: {
        status: 'yes',
        quote: 'The final grade must be 2.5 or better',
        asWritten: 'good',
        worstAllowedGermanGrade: null,
      },
    });
    expect(byType(rowsOf(r).parsed.requirements, 'gpa')).toMatchObject([
      { status: 'yes', isCheckable: false, value: { asWritten: 'good' } },
    ]);
  });

  it('an unclear grade stays a "mentioned on the page" row', () => {
    const r = reading({
      grade: {
        status: 'unknown',
        quote: 'The final grade must be 2.5 or better',
        asWritten: 'unclear',
        worstAllowedGermanGrade: null,
      },
    });
    expect(byType(rowsOf(r).parsed.requirements, 'gpa')).toMatchObject([
      { status: 'unknown', value: { mentionedOnPage: true } },
    ]);
  });

  it('a recommended GRE is not required', () => {
    const r = reading({
      gre: {
        status: 'no',
        quote: 'A GRE General Test is required for applicants',
        strength: 'recommended',
      },
    });
    expect(byType(rowsOf(r).parsed.requirements, 'gre')).toMatchObject([
      { status: 'no', value: { strength: 'recommended' } },
    ]);
  });

  it('a topic the text does not mention gets no row, also when the parser guessed one', () => {
    const rows = rowsOf(reading({ grade: null, gre: null, admissionTests: [] }))
      .parsed.requirements;
    expect(byType(rows, 'gpa')).toEqual([]);
    expect(byType(rows, 'gre')).toEqual([]);
  });

  it('a "may be invited" test is unknown', () => {
    const r = reading({
      admissionTests: [
        {
          status: 'unknown',
          quote: 'Suitable applicants are invited to an online interview.',
          kind: 'interview',
          mode: null,
          dateNote: null,
        },
      ],
    });
    expect(
      byType(rowsOf(r).parsed.requirements, 'admission_test'),
    ).toMatchObject([
      {
        status: 'unknown',
        value: { kind: 'interview', mentionedOnPage: true },
      },
    ]);
  });

  it('is stale, and changes nothing, when the admission text changed', () => {
    const changed = program(TEXT + ' New sentence.');
    const result = applyReading(changed, reading());
    expect(result.state).toBe('stale');
    expect(result.parsed).toBe(changed);
  });

  it('is stale when the page has no admission text any more', () => {
    expect(applyReading(program(null), reading()).state).toBe('stale');
  });

  it('applies nothing when one rule is broken', () => {
    const r = reading();
    r.ects = {
      ...r.ects!,
      quote: 'at least 180 ECTS credits, not on the page',
    };
    const p = program();
    const result = applyReading(p, r);
    expect(result.state).toBe('invalid');
    expect(result.parsed).toBe(p);
  });
});

describe('checkReading', () => {
  const errorsOf = (change: Partial<Reading>) =>
    checkReading(reading(change), TEXT);

  it('passes a good reading', () => {
    expect(checkReading(reading(), TEXT)).toEqual([]);
  });

  it('rejects a quote that is not in the text, letter for letter', () => {
    expect(
      errorsOf({
        gre: {
          status: 'yes',
          quote: 'A GRE general test is required',
          strength: 'required',
        },
      }),
    ).toEqual(['gre: quote not found in the admission text']);
  });

  it('rejects a quote that is too short or too long', () => {
    const r = reading();
    r.admissionTests[0].quote = 'interview';
    expect(checkReading(r, TEXT)).toEqual([
      'admission test 1: quote too short',
    ]);
    const long = 'x'.repeat(301);
    r.admissionTests[0].quote = long;
    expect(checkReading(r, TEXT + long)[0]).toContain('quote longer than 300');
  });

  it('rejects a grade that is not on the German scale', () => {
    const errors = errorsOf({
      grade: {
        status: 'yes',
        quote: 'The final grade must be 2.5 or better',
        asWritten: '5.0',
        worstAllowedGermanGrade: 5,
      },
    });
    expect(errors).toContain('grade: 5 is not a German grade');
  });

  it('rejects a grade that its own quote does not show', () => {
    expect(
      errorsOf({
        grade: {
          status: 'yes',
          quote: 'The final grade must be 2.5 or better',
          asWritten: '2.3',
          worstAllowedGermanGrade: 2.3,
        },
      }),
    ).toEqual(['grade: 2.3 does not appear in its quote']);
  });

  it('reads a German decimal comma as the same number', () => {
    const text = 'Abschlussnote 2,5 oder besser in einem Bachelor.';
    const r = reading({
      admissionTextHash: hashAdmissionText(text),
      grade: {
        status: 'yes',
        quote: 'Abschlussnote 2,5 oder besser',
        asWritten: '2,5',
        worstAllowedGermanGrade: 2.5,
      },
      gre: null,
      degreeField: null,
      ects: null,
      admissionTests: [],
    });
    expect(checkReading(r, text)).toEqual([]);
  });

  it('rejects credits its quote does not show, and impossible totals', () => {
    expect(
      errorsOf({
        ects: {
          quote: 'at least 180 ECTS credits (usually 210 ECTS)',
          minimumEcts: 240,
          usualEcts: null,
        },
      }),
    ).toEqual(['ects: 240 does not appear in its quote']);
    expect(
      errorsOf({
        ects: {
          quote: 'at least 180 ECTS credits (usually 210 ECTS)',
          minimumEcts: 210,
          usualEcts: 180,
        },
      }),
    ).toEqual(['ects: usual 180 is not above the minimum']);
  });

  it('rejects a field name that is not on our list', () => {
    expect(
      errorsOf({
        degreeField: {
          quote: "Bachelor's degree in mechanical engineering",
          fieldsAsWritten: ['mechanical engineering'],
          acceptedFields: ['Mech. Eng.'],
          listIsExhaustive: true,
          boardDecides: false,
        },
      }),
    ).toEqual(['degree field: "Mech. Eng." is not a field name']);
  });

  it('keeps GRE status and strength consistent', () => {
    const quote =
      'A GRE General Test is required for applicants with a degree from outside the EU.';
    expect(
      errorsOf({ gre: { status: 'yes', quote, strength: 'recommended' } }),
    ).toEqual([
      'gre: status yes needs strength required',
      'gre: a recommended GRE is status no',
    ]);
    expect(
      errorsOf({ gre: { status: 'no', quote, strength: 'required' } }),
    ).toEqual(['gre: a required GRE cannot be status no']);
  });
});

describe('loadReadings', () => {
  const dirWith = (files: Record<string, unknown>) => {
    const dir = mkdtempSync(join(tmpdir(), 'readings-'));
    for (const [name, data] of Object.entries(files))
      writeFileSync(join(dir, name), JSON.stringify(data));
    return dir;
  };

  it('is empty when there is no folder', () => {
    expect(loadReadings(join(tmpdir(), 'no-such-folder-gm28e')).size).toBe(0);
  });

  it('reads every batch file and ignores other files', () => {
    const dir = dirWith({
      'batch-01.json': [reading({ daadRef: 1 })],
      'batch-02.json': [reading({ daadRef: 2 })],
      'apply-report.json': { not: 'a reading' },
    });
    expect([...loadReadings(dir).keys()]).toEqual([1, 2]);
  });

  it('refuses a program read twice', () => {
    const dir = dirWith({
      'batch-01.json': [reading({ daadRef: 7 })],
      'batch-02.json': [reading({ daadRef: 7 })],
    });
    expect(() => loadReadings(dir)).toThrow('batch-02.json: 7 is read twice');
  });

  it('refuses a file that does not fit the shape', () => {
    const dir = dirWith({
      'batch-01.json': [{ ...reading(), extraField: true }],
    });
    expect(() => loadReadings(dir)).toThrow(
      'batch-01.json: not a valid reading file',
    );
  });
});
