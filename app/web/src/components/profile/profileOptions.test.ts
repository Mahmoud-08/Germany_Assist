import { describe, expect, it } from 'vitest';
import type { ProfileOptions } from '../../api/client';
import {
  categoryOfSpecialty,
  specialtiesOf,
  universityOptions,
} from './profileOptions';

const options: ProfileOptions = {
  degrees: [],
  fieldCategories: ['Computer Science', 'Engineering', 'Other'],
  fieldTree: [
    {
      category: 'Computer Science',
      fields: ['Artificial Intelligence', 'Software Engineering'],
    },
    { category: 'Engineering', fields: ['Civil Engineering'] },
  ],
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

describe('specialtiesOf', () => {
  it('gives the specialties of the chosen category only', () => {
    expect(specialtiesOf(options, 'Computer Science')).toEqual([
      'Artificial Intelligence',
      'Software Engineering',
    ]);
    expect(specialtiesOf(options, 'Engineering')).toEqual(['Civil Engineering']);
  });

  it('gives none for Other, for no category, or for a name we do not know', () => {
    expect(specialtiesOf(options, 'Other')).toEqual([]);
    expect(specialtiesOf(options, '')).toEqual([]);
    expect(specialtiesOf(options, 'Medicine')).toEqual([]);
  });
});

describe('categoryOfSpecialty', () => {
  it('finds the category of a specialty saved by an older profile', () => {
    expect(categoryOfSpecialty(options, 'Civil Engineering')).toBe('Engineering');
    expect(categoryOfSpecialty(options, 'Artificial Intelligence')).toBe(
      'Computer Science',
    );
  });

  it('gives nothing for a name that is in no category', () => {
    expect(categoryOfSpecialty(options, 'Other')).toBe('');
    expect(categoryOfSpecialty(options, 'Basket Weaving')).toBe('');
  });
});
