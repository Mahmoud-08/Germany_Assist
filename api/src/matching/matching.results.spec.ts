import {
  fitsPreferences,
  groupResults,
  pageOfGroups,
  totalsOf,
} from './matching.results';
import { Eligibility, FieldFit } from './matching.types';

const item = (
  name: string,
  status: Eligibility,
  fieldFit: FieldFit = 'unknown',
  id = name,
) => ({ status, fieldFit, program: { id, name } });

const names = (list: { program: { name: string } }[]) =>
  list.map((i) => i.program.name);

describe('groupResults', () => {
  it('puts each program in the group of its status', () => {
    const groups = groupResults([
      item('A', 'eligible'),
      item('B', 'partially_eligible'),
      item('C', 'not_eligible'),
      item('D', 'partially_eligible'),
    ]);
    expect(names(groups.eligible)).toEqual(['A']);
    expect(names(groups.partially_eligible)).toEqual(['B', 'D']);
    expect(names(groups.not_eligible)).toEqual(['C']);
  });

  it('keeps all three groups, empty ones as empty lists', () => {
    expect(groupResults([])).toEqual({
      eligible: [],
      partially_eligible: [],
      not_eligible: [],
    });
  });

  it('orders by field fit, closest first, then by name', () => {
    const groups = groupResults([
      item('A different', 'partially_eligible', 'different'),
      item('B unknown', 'partially_eligible', 'unknown'),
      item('C category', 'partially_eligible', 'same_category'),
      item('E specialty', 'partially_eligible', 'same_specialty'),
      item('D specialty', 'partially_eligible', 'same_specialty'),
    ]);
    expect(names(groups.partially_eligible)).toEqual([
      'D specialty',
      'E specialty',
      'C category',
      'B unknown',
      'A different',
    ]);
  });

  it('never moves a program to another group because of its field fit', () => {
    const groups = groupResults([
      item('Far but eligible', 'eligible', 'different'),
      item('Close but not eligible', 'not_eligible', 'same_specialty'),
    ]);
    expect(names(groups.eligible)).toEqual(['Far but eligible']);
    expect(names(groups.not_eligible)).toEqual(['Close but not eligible']);
  });

  it('breaks a name tie with the id, so the order is stable', () => {
    const groups = groupResults([
      item('Same', 'eligible', 'unknown', 'b'),
      item('Same', 'eligible', 'unknown', 'a'),
    ]);
    expect(groups.eligible.map((i) => i.program.id)).toEqual(['a', 'b']);
  });
});

describe('fitsPreferences', () => {
  const program = (startTerms: string[], teachingLanguages: string[]) => ({
    startTerms,
    teachingLanguages,
  });

  it('keeps everything when the student has no preferences', () => {
    expect(fitsPreferences({}, program(['winter'], ['English']))).toBe(true);
    expect(fitsPreferences({ preferences: {} }, program([], []))).toBe(true);
  });

  it('hides a program that does not start in the chosen intake', () => {
    expect(
      fitsPreferences({ targetIntake: 'summer' }, program(['winter'], [])),
    ).toBe(false);
    expect(
      fitsPreferences(
        { targetIntake: 'winter' },
        program(['winter', 'summer'], []),
      ),
    ).toBe(true);
  });

  it('keeps a program whose start terms are not known', () => {
    expect(
      fitsPreferences({ targetIntake: 'summer' }, program([], ['English'])),
    ).toBe(true);
  });

  it('English only excludes programs that also teach in German', () => {
    const pref = (languageOfInstruction: 'english_only') => ({
      preferences: { languageOfInstruction },
    });
    expect(
      fitsPreferences(pref('english_only'), program([], ['English'])),
    ).toBe(true);
    expect(
      fitsPreferences(pref('english_only'), program([], ['English', 'German'])),
    ).toBe(false);
    expect(fitsPreferences(pref('english_only'), program([], ['German']))).toBe(
      false,
    );
  });

  it('German only and both follow the same three-way meaning', () => {
    const german = { preferences: { languageOfInstruction: 'german_only' } };
    const both = { preferences: { languageOfInstruction: 'both' } };
    expect(fitsPreferences(german as never, program([], ['German']))).toBe(
      true,
    );
    expect(fitsPreferences(german as never, program([], ['English']))).toBe(
      false,
    );
    expect(
      fitsPreferences(both as never, program([], ['English', 'German'])),
    ).toBe(true);
    expect(fitsPreferences(both as never, program([], ['English']))).toBe(
      false,
    );
  });

  it('keeps a program whose teaching languages are not known', () => {
    expect(
      fitsPreferences(
        { preferences: { languageOfInstruction: 'german_only' } },
        program(['winter'], []),
      ),
    ).toBe(true);
  });
});

describe('paging the groups', () => {
  // 5 partial, 2 not eligible, 0 eligible, already in the order groupResults gives.
  const groups = groupResults([
    ...['a', 'b', 'c', 'd', 'e'].map((n) => item(n, 'partially_eligible')),
    item('x', 'not_eligible'),
    item('y', 'not_eligible'),
  ]);

  it('counts the full groups, whatever page is shown', () => {
    expect(totalsOf(groups)).toEqual({
      eligible: 0,
      partially_eligible: 5,
      not_eligible: 2,
    });
  });

  it('without a status gives the first page of every group', () => {
    const paged = pageOfGroups(groups, { page: 1, limit: 2 });
    expect(names(paged.partially_eligible)).toEqual(['a', 'b']);
    expect(names(paged.not_eligible)).toEqual(['x', 'y']);
    expect(paged.eligible).toEqual([]);
  });

  it('with a status gives only that group, at the requested page', () => {
    const paged = pageOfGroups(groups, {
      status: 'partially_eligible',
      page: 2,
      limit: 2,
    });
    expect(names(paged.partially_eligible)).toEqual(['c', 'd']);
    expect(paged.not_eligible).toEqual([]);
    expect(paged.eligible).toEqual([]);
  });

  it('the last page is short, and a page past the end is empty', () => {
    const last = pageOfGroups(groups, {
      status: 'partially_eligible',
      page: 3,
      limit: 2,
    });
    expect(names(last.partially_eligible)).toEqual(['e']);
    const beyond = pageOfGroups(groups, {
      status: 'partially_eligible',
      page: 4,
      limit: 2,
    });
    expect(beyond.partially_eligible).toEqual([]);
  });

  it('pages never repeat or skip a program', () => {
    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const paged = pageOfGroups(groups, {
        status: 'partially_eligible',
        page,
        limit: 2,
      });
      seen.push(...names(paged.partially_eligible));
    }
    expect(seen).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
