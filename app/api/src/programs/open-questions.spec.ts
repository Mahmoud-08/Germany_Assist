import { openQuestionsOf } from './open-questions';

describe('openQuestionsOf', () => {
  it('returns the list of questions', () => {
    expect(
      openQuestionsOf({ openQuestions: ['Is an essay required?'] }),
    ).toEqual(['Is an essay required?']);
  });

  it('returns nothing when there is no extra or no list', () => {
    for (const extra of [
      null,
      undefined,
      {},
      { openQuestions: 'one' },
      'x',
      5,
    ]) {
      expect(openQuestionsOf(extra)).toEqual([]);
    }
  });

  it('drops entries that are not non-empty text', () => {
    expect(
      openQuestionsOf({ openQuestions: ['ok', '', '  ', 3, null] }),
    ).toEqual(['ok']);
  });
});
