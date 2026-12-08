import { describe, expect, it } from 'vitest';
import { otherTheme, parseTheme } from './theme';

describe('parseTheme', () => {
  it('is dark when nothing is saved (the default)', () => {
    expect(parseTheme(null)).toBe('dark');
  });

  it('keeps a saved choice', () => {
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
  });

  it('treats anything unexpected as the default', () => {
    expect(parseTheme('')).toBe('dark');
    expect(parseTheme('LIGHT')).toBe('dark');
    expect(parseTheme('{"theme":"light"}')).toBe('dark');
  });
});

describe('otherTheme', () => {
  it('switches between the two', () => {
    expect(otherTheme('dark')).toBe('light');
    expect(otherTheme('light')).toBe('dark');
  });
});
