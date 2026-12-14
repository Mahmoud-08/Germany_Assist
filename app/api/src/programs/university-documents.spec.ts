import {
  buildUniversityDocuments,
  STANDARD_ITEMS,
  statusOf,
  type DocumentSource,
  type StoredFact,
} from './university-documents';

const at = new Date('2026-12-14T10:00:00Z');
const doc = (
  kind: string,
  status: StoredFact['status'],
  extra: Record<string, unknown> = {},
): StoredFact => ({
  topic: 'document',
  status,
  value: {
    kind,
    nameAsWritten: kind,
    description: `About ${kind}.`,
    optional: false,
    ...extra,
  },
  quote: `The ${kind} is described here in a sentence.`,
  pdfPage: null,
  url: 'https://uni.example/admission',
  fetchedAt: at,
});
const src = (
  status: DocumentSource['status'],
  optional = false,
): DocumentSource => ({
  status,
  optional,
  nameAsWritten: 'x',
  description: 'x',
  quote: 'q',
  url: 'u',
  pdfPage: null,
  fetchedAt: at,
});

describe('statusOf', () => {
  it('silence is "not stated", never "not required"', () => {
    expect(statusOf([])).toBe('not_stated');
  });
  it('a required "yes" wins over an optional one and over a "no"', () => {
    expect(statusOf([src('no'), src('yes', true), src('yes')])).toBe(
      'required',
    );
  });
  it('only optional "yes" facts make it optional', () => {
    expect(statusOf([src('yes', true)])).toBe('optional');
  });
  it('an explicit "no" is "not required"; only "unknown" is "unclear"', () => {
    expect(statusOf([src('no'), src('unknown')])).toBe('not_required');
    expect(statusOf([src('unknown')])).toBe('unclear');
  });
});

describe('buildUniversityDocuments', () => {
  it('lists all 17 items in the fixed order, even when nothing was read', () => {
    const result = buildUniversityDocuments(null, []);
    expect(result.items.map((i) => i.kind)).toEqual([...STANDARD_ITEMS]);
    expect(result.items.every((i) => i.status === 'not_stated')).toBe(true);
    expect(result).toMatchObject({
      readAt: null,
      model: null,
      extras: [],
      admissionsContact: null,
    });
  });

  it('fills items from facts, keeps every source, groups other items by name', () => {
    const result = buildUniversityDocuments(
      { finishedAt: at, model: 'gemini-3.8-flash' },
      [
        doc('cv', 'yes'),
        doc('cv', 'yes', { optional: true }),
        doc('gre_gmat', 'no'),
        doc('other', 'yes', { nameAsWritten: 'Portfolio' }),
        doc('other', 'yes', { nameAsWritten: 'portfolio ' }),
        {
          topic: 'admissions_contact',
          status: 'yes',
          value: {
            email: 'mai@uni.example',
            officeAsWritten: 'Program coordinator',
          },
          quote: 'Questions: mai@uni.example',
          pdfPage: null,
          url: 'https://uni.example/contact',
          fetchedAt: at,
        },
        // A fact of another topic is not a document.
        { ...doc('cv', 'yes'), topic: 'english' },
      ],
    );
    const item = (k: string) => result.items.find((i) => i.kind === k)!;
    expect(item('cv')).toMatchObject({ status: 'required' });
    expect(item('cv').sources).toHaveLength(2);
    expect(item('gre_gmat').status).toBe('not_required');
    expect(item('aps').status).toBe('not_stated');
    expect(result.extras).toEqual([
      expect.objectContaining({
        kind: 'other',
        name: 'Portfolio',
        status: 'required',
      }),
    ]);
    expect(result.extras[0].sources).toHaveLength(2);
    expect(result.admissionsContact).toMatchObject({
      email: 'mai@uni.example',
      office: 'Program coordinator',
      url: 'https://uni.example/contact',
    });
    expect(result).toMatchObject({ readAt: at, model: 'gemini-3.8-flash' });
  });
});
