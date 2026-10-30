import { describe, expect, it } from 'vitest';
import type { ProfileOptions } from '../../api/client';
import { universityOptions } from './profileOptions';

const options: ProfileOptions = {
  degrees: [],
  fields: [],
  universities: [
    {
      key: 'cairo_university',
      name: 'Cairo University',
      name_ar: 'جامعة القاهرة',
    },
    { key: 'merit_university', name: 'Merit University' },
  ],
  otherUniversity: 'other',
};

describe('universityOptions', () => {
  it('shows the Arabic name beside the English one when there is one', () => {
    const [cairo, merit] = universityOptions(options);
    expect(cairo).toEqual({
      value: 'cairo_university',
      label: 'Cairo University — جامعة القاهرة',
    });
    expect(merit.label).toBe('Merit University');
  });

  it('ends with the way out, using the key the API gave', () => {
    const list = universityOptions(options);
    expect(list.at(-1)).toEqual({
      value: 'other',
      label: 'Other / not in this list',
    });
  });
});
