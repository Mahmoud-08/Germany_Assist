import { join } from 'node:path';
import { loadContent, parseContent } from './content.loader';

const source = `
    source:
      url: https://example.org
      quote: A quote.
      checked_at: "2026-10-26"`;

const step = (key: string, extra = '') => `
  - key: ${key}
    title: Title ${key}
    phase: Phase
    phase_order: 10${extra}${source}`;

const steps = (...items: string[]) => `steps:${items.join('')}`;
const noDocuments = 'documents: []';

describe('parseContent', () => {
  it('accepts valid content and fills the defaults', () => {
    const content = parseContent(
      steps(step('a'), step('b', '\n    depends_on: [a]')),
      `documents:\n  - key: doc${source.replace('\n    ', '\n    ')}\n    name: Doc\n    steps: [a]`,
    );
    expect(content.steps).toHaveLength(2);
    expect(content.steps[0].depends_on).toEqual([]);
    expect(content.documents[0].needs_attestation).toBe('unknown');
  });

  it('rejects an item without a source', () => {
    const noSource = `
  - key: a
    title: A
    phase: P
    phase_order: 1`;
    expect(() => parseContent(`steps:${noSource}`, noDocuments)).toThrow(
      /steps\.0\.source/,
    );
  });

  it('rejects an unknown step in depends_on', () => {
    expect(() =>
      parseContent(
        steps(step('a', '\n    depends_on: [missing]')),
        noDocuments,
      ),
    ).toThrow(/unknown step "missing"/);
  });

  it('rejects an unknown step in a document', () => {
    expect(() =>
      parseContent(
        steps(step('a')),
        `documents:\n  - key: doc\n    name: Doc\n    steps: [missing]${source}`,
      ),
    ).toThrow(/document "doc": unknown step "missing"/);
  });

  it('rejects duplicate keys', () => {
    expect(() =>
      parseContent(steps(step('a'), step('a')), noDocuments),
    ).toThrow(/duplicate key "a"/);
  });

  it('rejects a dependency cycle', () => {
    expect(() =>
      parseContent(
        steps(
          step('a', '\n    depends_on: [b]'),
          step('b', '\n    depends_on: [a]'),
        ),
        noDocuments,
      ),
    ).toThrow(/cycle a -> b -> a/);
  });

  it('rejects a cost where min is above max', () => {
    expect(() =>
      parseContent(
        steps(step('a', '\n    cost: { min: 9, max: 1, currency: EUR }')),
        noDocuments,
      ),
    ).toThrow(/cost\.min must not be above cost\.max/);
  });

  it('rejects a cost without a currency', () => {
    expect(() =>
      parseContent(
        steps(step('a', '\n    cost: { min: 1, max: 2 }')),
        noDocuments,
      ),
    ).toThrow(/currency/);
  });
});

describe('Arabic content', () => {
  it('is optional', () => {
    const content = parseContent(steps(step('a')), noDocuments);
    expect(content.steps[0].ar).toBeUndefined();
  });

  it('is kept when given, on steps and documents', () => {
    const content = parseContent(
      steps(
        step(
          'a',
          '\n    tips: [One]\n    ar:\n      title: عنوان\n      where_ar: مكتب\n      tips: [نصيحة]',
        ),
      ),
      `documents:\n  - key: doc\n    name: Doc\n    ar:\n      name: مستند${source}`,
    );
    expect(content.steps[0].ar?.title).toBe('عنوان');
    expect(content.steps[0].ar?.where_ar).toBe('مكتب');
    expect(content.documents[0].ar?.name).toBe('مستند');
  });

  it('rejects Arabic tips that do not match the English count', () => {
    expect(() =>
      parseContent(
        steps(
          step('a', '\n    tips: [One, Two]\n    ar:\n      tips: [نصيحة]'),
        ),
        noDocuments,
      ),
    ).toThrow(/step "a": ar\.tips has 1 items, English has 2/);
  });

  it('rejects Arabic warnings when English has none', () => {
    expect(() =>
      parseContent(
        steps(step('a', '\n    ar:\n      warnings: [تحذير]')),
        noDocuments,
      ),
    ).toThrow(/ar\.warnings has 1 items, English has 0/);
  });
});

describe('when', () => {
  it('accepts a valid condition', () => {
    const when = '\n    when: { university_kind: public, route: [uni_assist] }';
    const content = parseContent(steps(step('a', when)), noDocuments);
    expect(content.steps[0].when).toEqual({
      university_kind: 'public',
      route: ['uni_assist'],
    });
  });

  it('rejects a bad value', () => {
    const when = '\n    when: { route: [nowhere] }';
    expect(() => parseContent(steps(step('a', when)), noDocuments)).toThrow(
      /steps\.0\.when\.route/,
    );
  });

  it('rejects an unknown key, so a typo cannot switch a rule off', () => {
    const when = '\n    when: { univrsity_kind: public }';
    expect(() => parseContent(steps(step('a', when)), noDocuments)).toThrow(
      /steps\.0\.when/,
    );
  });
});

describe('the real content files', () => {
  it('are valid', () => {
    const content = loadContent(join(__dirname, '..', '..', 'content'));
    expect(content.steps.length).toBeGreaterThan(0);
    expect(content.documents.length).toBeGreaterThan(0);
  });
});

describe('universities', () => {
  const uni = (key: string, extra = '') => `
  - key: ${key}
    name: Uni ${key}
    anabin_name: Anabin ${key}
    status: h_plus
    kind: state${extra}${source}`;
  const list = (...items: string[]) => `universities:${items.join('')}`;
  const parse = (text: string) => () =>
    parseContent(steps(step('a')), noDocuments, text);

  it('accepts a list and fills the defaults', () => {
    const content = parseContent(
      steps(step('a')),
      noDocuments,
      list(uni('one')),
    );
    expect(content.universities[0].former_names).toEqual([]);
    expect(content.universities[0].name_ar).toBeUndefined();
  });

  it('rejects an unknown status', () => {
    const bad = uni('one').replace('h_plus', 'h_maybe');
    expect(parse(list(bad))).toThrow(/universities\.0\.status/);
  });

  it('rejects a duplicate key and the reserved key "other"', () => {
    expect(parse(list(uni('one'), uni('one')))).toThrow(/duplicate key "one"/);
    expect(parse(list(uni('other')))).toThrow(/"other" is reserved/);
  });

  it("rejects a former name that is another university's name", () => {
    const renamed = uni('two', '\n    former_names: ["Uni one"]');
    expect(parse(list(uni('one'), renamed))).toThrow(/former name "Uni one"/);
  });

  it('are valid in the real file, with a source on every entry', () => {
    const { universities } = loadContent(
      join(__dirname, '..', '..', 'content'),
    );
    expect(universities.length).toBeGreaterThan(80);
    expect(universities.every((u) => u.source.checked_at)).toBe(true);
    const capital = universities.find((u) => u.key === 'capital_university');
    expect(capital?.former_names).toContain('Helwan University');
  });
});
