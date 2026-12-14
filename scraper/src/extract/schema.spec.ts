import { describe, expect, it } from 'vitest';
import { AnswerSchema, checkFactValue, DOCUMENT_KINDS } from './schema.js';

const base = { status: 'yes' as const, pageId: 'P1', note: null };

const doc = {
  ...base,
  quote: 'Please upload your curriculum vitae in tabular form.',
  kind: 'cv' as const,
  nameAsWritten: 'curriculum vitae',
  description: 'A CV in tabular form.',
  optional: false,
};

const contact = {
  ...base,
  quote: 'Questions about applications: admission@uni-example.de',
  email: 'Admission@uni-example.de',
  officeAsWritten: 'Admissions Office',
};

describe('document facts (GM-67)', () => {
  it("covers the owner's 17 standard items plus other", () => {
    expect(DOCUMENT_KINDS).toHaveLength(18);
    expect(DOCUMENT_KINDS).toContain('aps');
    expect(DOCUMENT_KINDS).toContain('certified_copies_translations');
    expect(DOCUMENT_KINDS.at(-1)).toBe('other');
  });

  it('stores kind, name, description and optional', () => {
    expect(checkFactValue('document', doc)).toEqual({
      ok: true,
      value: {
        kind: 'cv',
        nameAsWritten: 'curriculum vitae',
        description: 'A CV in tabular form.',
        optional: false,
      },
    });
  });

  it('keeps an explicit "not required" item', () => {
    const r = checkFactValue('document', { ...doc, status: 'no' });
    expect(r.ok).toBe(true);
  });

  it('refuses "not required" and "optional" at once, and an empty description', () => {
    expect(
      checkFactValue('document', { ...doc, status: 'no', optional: true }),
    ).toEqual({ ok: false, reason: 'value_invalid' });
    expect(checkFactValue('document', { ...doc, description: ' ' })).toEqual({
      ok: false,
      reason: 'value_invalid',
    });
  });

  it('refuses a kind outside the list in the answer schema', () => {
    const answer = {
      english: [],
      german: [],
      grade: [],
      gre: [],
      degree_field: [],
      ects: [],
      application_route: [],
      document: [{ ...doc, kind: 'diploma' }],
      admissions_contact: [],
    };
    expect(AnswerSchema.safeParse(answer).success).toBe(false);
  });
});

describe('admissions contact facts (GM-67)', () => {
  it('stores the address in lower case with the office', () => {
    expect(checkFactValue('admissions_contact', contact)).toEqual({
      ok: true,
      value: {
        email: 'admission@uni-example.de',
        officeAsWritten: 'Admissions Office',
      },
    });
  });

  it('accepts a mailto: prefix and no office', () => {
    const r = checkFactValue('admissions_contact', {
      ...contact,
      email: 'mailto:admission@uni-example.de',
      officeAsWritten: null,
    });
    expect(r).toEqual({
      ok: true,
      value: { email: 'admission@uni-example.de' },
    });
  });

  it('refuses an address that is not inside the quote (a guessed address)', () => {
    expect(
      checkFactValue('admissions_contact', {
        ...contact,
        email: 'international@uni-example.de',
      }),
    ).toEqual({ ok: false, reason: 'value_invalid' });
  });

  it('refuses something that is not an address', () => {
    for (const email of ['admission', 'a@b', 'Prof. Müller <a@b.de>']) {
      expect(
        checkFactValue('admissions_contact', {
          ...contact,
          quote: `Contact: ${email} for questions`,
          email,
        }).ok,
      ).toBe(false);
    }
  });
});
