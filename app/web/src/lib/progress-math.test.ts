import { describe, expect, it } from 'vitest';
import { lockedBy, phaseProgress, progressOf } from './progress-math';

const step = (
  key: string,
  status: 'required' | 'conditional' = 'required',
  choose_one?: string,
) => ({
  step: { key, title: `Title ${key}`, phase: 'P', choose_one },
  status,
});

describe('progressOf', () => {
  const steps = [step('a'), step('b'), step('c'), step('x', 'conditional')];

  it('counts only required steps', () => {
    const p = progressOf(steps, ['a']);
    expect(p).toMatchObject({ done: 1, total: 3, percent: 33 });
  });

  it('a ticked conditional step does not move the percentage', () => {
    expect(progressOf(steps, ['a', 'x']).percent).toBe(33);
    expect(progressOf(steps, ['a', 'x']).conditionalOpen).toBe(0);
    expect(progressOf(steps, ['a']).conditionalOpen).toBe(1);
  });

  it('reaches 100 when every required step is ticked, conditional ones open or not', () => {
    const p = progressOf(steps, ['a', 'b', 'c']);
    expect(p.percent).toBe(100);
    expect(p.nextTitle).toBeUndefined();
  });

  it('ignores ticked keys that are not in this checklist', () => {
    expect(progressOf(steps, ['gone', 'also-gone'])).toMatchObject({
      done: 0,
      total: 3,
    });
  });

  it('next is the first required step not ticked, in list order', () => {
    expect(progressOf(steps, ['a', 'c']).nextTitle).toBe('Title b');
    expect(progressOf(steps, []).nextTitle).toBe('Title a');
  });

  it('an empty checklist is 0 percent, not NaN', () => {
    expect(progressOf([], ['a'])).toMatchObject({
      done: 0,
      total: 0,
      percent: 0,
      nextTitle: undefined,
    });
  });
});

describe('phaseProgress', () => {
  it('is complete only when every required step in the phase is ticked', () => {
    const items = [step('a'), step('b'), step('x', 'conditional')];
    expect(phaseProgress(items, ['a'])).toEqual({
      done: 1,
      total: 2,
      complete: false,
    });
    expect(phaseProgress(items, ['a', 'b']).complete).toBe(true);
  });

  it('a phase with only conditional steps is never complete', () => {
    const items = [step('x', 'conditional')];
    expect(phaseProgress(items, ['x']).complete).toBe(false);
  });
});

describe('alternatives (choose_one)', () => {
  // the real shape: a normal step, two alternatives (both conditional), a normal step
  const steps = [
    step('s1'),
    step('pub', 'conditional', 'stamp'),
    step('priv', 'conditional', 'stamp'),
    step('cert'),
  ];

  it('count as one step, so the phase has 3 and not 2', () => {
    expect(progressOf(steps, [])).toMatchObject({ done: 0, total: 3, percent: 0 });
    expect(phaseProgress(steps, []).total).toBe(3);
  });

  it('either alternative completes the step, and only once', () => {
    expect(progressOf(steps, ['pub']).done).toBe(1);
    expect(progressOf(steps, ['priv']).done).toBe(1);
    expect(progressOf(steps, ['pub', 'priv']).done).toBe(1);
  });

  it('are not counted again as open conditional steps', () => {
    expect(progressOf(steps, []).conditionalOpen).toBe(0);
  });

  it('next names both alternatives at the place of the first one', () => {
    expect(progressOf(steps, ['s1']).nextTitle).toBe('Title pub or Title priv');
    expect(progressOf(steps, ['s1', 'priv']).nextTitle).toBe('Title cert');
  });

  it('a group with one member in this checklist still counts as one step', () => {
    expect(progressOf([step('pub', 'required', 'stamp')], [])).toMatchObject({
      total: 1,
    });
  });
});

describe('lockedBy', () => {
  const steps = [step('pub', 'conditional', 'stamp'), step('priv', 'conditional', 'stamp'), step('x')];

  it('locks an alternative while the other one is ticked, and says which', () => {
    expect(lockedBy(steps, ['pub'], 'priv')).toBe('Title pub');
  });

  it('never locks the ticked one itself, a free one, or a step outside a group', () => {
    expect(lockedBy(steps, ['pub'], 'pub')).toBeUndefined();
    expect(lockedBy(steps, [], 'priv')).toBeUndefined();
    expect(lockedBy(steps, ['pub'], 'x')).toBeUndefined();
  });
});
