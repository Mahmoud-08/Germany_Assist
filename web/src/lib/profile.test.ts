import { describe, expect, it } from 'vitest';
import {
  EMPTY_FORM,
  formToProfile,
  parseProfile,
  profileToForm,
} from './profile';

describe('formToProfile', () => {
  it('leaves out every unanswered field', () => {
    expect(formToProfile(EMPTY_FORM)).toEqual({});
  });

  it('trims text and turns number text into numbers', () => {
    const profile = formToProfile({
      ...EMPTY_FORM,
      university: '  Cairo University ',
      gradingSystem: 'percentage',
      gpa: '82.5',
    });
    expect(profile).toEqual({
      university: 'Cairo University',
      gradingSystem: 'percentage',
      gpa: 82.5,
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

  it('puts the instruction language under preferences', () => {
    const profile = formToProfile({
      ...EMPTY_FORM,
      languageOfInstruction: 'english_only',
    });
    expect(profile.preferences).toEqual({ languageOfInstruction: 'english_only' });
  });
});

describe('profileToForm', () => {
  it('round-trips with formToProfile', () => {
    const form = {
      ...EMPTY_FORM,
      degree: 'BSc',
      gradingSystem: 'gpa_4',
      gpa: '3.2',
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
