import { describe, expect, it } from 'vitest';
import {
  EMPTY_FORM,
  formToProfile,
  parseProfile,
  profileToForm,
} from './profile';

describe('field of study (two levels)', () => {
  it('sends the category, and the specialty only when one is chosen', () => {
    const both = formToProfile({
      ...EMPTY_FORM,
      fieldCategory: 'Computer Science',
      field: 'Artificial Intelligence',
    });
    expect(both).toEqual({
      fieldCategory: 'Computer Science',
      field: 'Artificial Intelligence',
    });
    const categoryOnly = formToProfile({
      ...EMPTY_FORM,
      fieldCategory: 'Engineering',
    });
    expect(categoryOnly).toEqual({ fieldCategory: 'Engineering' });
    expect(categoryOnly).not.toHaveProperty('field');
  });

  it('reads both answers back into the form, and an old profile gives an empty category', () => {
    const form = profileToForm({
      fieldCategory: 'Computer Science',
      field: 'Data Science',
    });
    expect(form).toMatchObject({
      fieldCategory: 'Computer Science',
      field: 'Data Science',
    });
    // saved before the category existed: the page fills the category in from the specialty
    expect(profileToForm({ field: 'Data Science' }).fieldCategory).toBe('');
  });
});

describe('formToProfile', () => {
  it('leaves out every unanswered field', () => {
    expect(formToProfile(EMPTY_FORM)).toEqual({});
  });

  it('trims text and turns number text into numbers', () => {
    const profile = formToProfile({
      ...EMPTY_FORM,
      university: '  Cairo University ',
      gradingSystem: 'gpa_4',
      gpa: '3.5',
    });
    expect(profile).toEqual({
      university: 'Cairo University',
      gradingSystem: 'gpa_4',
      gpa: 3.5,
    });
  });

  it('builds a certificate only when a test is chosen', () => {
    const withTest = formToProfile({
      ...EMPTY_FORM,
      englishTest: 'ielts',
      englishScore: '6.5',
    });
    expect(withTest.english).toMatchObject({ test: 'ielts', score: 6.5 });

    const withoutTest = formToProfile({ ...EMPTY_FORM, englishScore: '6.5' });
    expect(withoutTest.english).toBeUndefined();
  });

  it('drops number text that is not a number instead of sending a guess', () => {
    expect(formToProfile({ ...EMPTY_FORM, gpa: 'abc' }).gpa).toBeUndefined();
  });

  it('sends the pass mark as a number, and leaves it out when empty', () => {
    const form = { ...EMPTY_FORM, gradingSystem: 'gpa_4', gpa: '3' };
    expect(formToProfile({ ...form, minPassGrade: '2' }).minPassGrade).toBe(2);
    expect(formToProfile(form)).not.toHaveProperty('minPassGrade');
  });

  it('puts the instruction language under preferences', () => {
    const profile = formToProfile({
      ...EMPTY_FORM,
      languageOfInstruction: 'english_only',
    });
    expect(profile.preferences).toEqual({ languageOfInstruction: 'english_only' });
  });
});

it('sends the English-taught answer at the top level, and leaves it out when empty', () => {
  expect(
    formToProfile({ ...EMPTY_FORM, taughtInEnglish: 'yes' }).taughtInEnglish,
  ).toBe('yes');
  expect(formToProfile(EMPTY_FORM)).not.toHaveProperty('taughtInEnglish');
});

describe('profileToForm', () => {
  it('round-trips with formToProfile', () => {
    const form = {
      ...EMPTY_FORM,
      degree: 'BSc',
      gradingSystem: 'gpa_4',
      gpa: '3.2',
      minPassGrade: '2',
      taughtInEnglish: 'unknown',
      germanTest: 'testdaf',
      germanScore: '4',
      targetIntake: 'winter',
    };
    expect(profileToForm(formToProfile(form))).toEqual(form);
  });
});

describe('parseProfile', () => {
  it('reads a saved profile', () => {
    expect(parseProfile('{"degree":"BSc","gpa":80}')).toEqual({
      degree: 'BSc',
      gpa: 80,
    });
  });

  it('returns an empty profile for nothing, bad JSON or a non-object', () => {
    expect(parseProfile(null)).toEqual({});
    expect(parseProfile('{oops')).toEqual({});
    expect(parseProfile('[1,2]')).toEqual({});
    expect(parseProfile('"text"')).toEqual({});
  });

  it('drops values of the wrong type and unknown fields', () => {
    expect(parseProfile('{"degree":5,"gpa":"high","hack":true}')).toEqual({});
  });
});
