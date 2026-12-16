import { describe, expect, it } from 'vitest';
import { foldLine, toIcs, type CalendarEvent } from './ics';

const NOW = new Date('2026-12-16T09:30:15.123Z');
const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  uid: 'u1@germany-assist',
  date: '2027-03-03',
  summary: 'Start: stamp',
  description: 'Takes up to 14 days.',
  ...over,
});
const bytes = (text: string) => new TextEncoder().encode(text).length;
// Undoes the folding, the way a calendar app reads the file.
const unfold = (text: string) => text.replace(/\r\n /g, '');

describe('toIcs', () => {
  it('wraps the events in a calendar, with CR LF line ends', () => {
    const text = toIcs([event()], NOW);
    const lines = text.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('UID:u1@germany-assist');
    expect(lines).toContain('DTSTAMP:20261216T093015Z');
    expect(lines.slice(-2)).toEqual(['END:VCALENDAR', '']);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/); // no lone line ends
  });

  it('writes an all-day event that ends on the next day', () => {
    const text = toIcs([event()], NOW);
    expect(text).toContain('DTSTART;VALUE=DATE:20270303\r\n');
    expect(text).toContain('DTEND;VALUE=DATE:20270304\r\n');
  });

  it('rolls the end date over a month, a year and a leap day', () => {
    const end = (date: string) =>
      /DTEND;VALUE=DATE:(\d+)/.exec(toIcs([event({ date })], NOW))![1];
    expect(end('2027-04-30')).toBe('20270501');
    expect(end('2027-12-31')).toBe('20280101');
    expect(end('2028-02-28')).toBe('20280229');
    expect(end('2027-02-28')).toBe('20270301');
  });

  it('escapes the characters that mean something in the format', () => {
    const text = unfold(
      toIcs([event({ summary: 'a, b; c \\ d', description: 'one\ntwo' })], NOW),
    );
    expect(text).toContain('SUMMARY:a\\, b\\; c \\\\ d\r\n');
    expect(text).toContain('DESCRIPTION:one\\ntwo\r\n');
  });

  it('has one VEVENT per event, and a valid empty calendar for none', () => {
    const two = toIcs([event(), event({ uid: 'u2' })], NOW);
    expect(two.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(toIcs([], NOW)).not.toContain('VEVENT');
  });
});

describe('foldLine', () => {
  it('leaves a short line alone', () => {
    expect(foldLine('SUMMARY:short')).toBe('SUMMARY:short');
  });

  it('keeps every line at 75 bytes or less and loses nothing', () => {
    const line = `DESCRIPTION:${'x'.repeat(300)}`;
    const folded = foldLine(line);
    expect(folded.split('\r\n').every((l) => bytes(l) <= 75)).toBe(true);
    expect(folded.split('\r\n').length).toBeGreaterThan(3);
    expect(unfold(folded)).toBe(line);
  });

  it('counts bytes, not letters, and never cuts an Arabic letter in half', () => {
    const line = `SUMMARY:${'مكتب التصديقات '.repeat(12)}`;
    const folded = foldLine(line);
    expect(folded.split('\r\n').every((l) => bytes(l) <= 75)).toBe(true);
    expect(unfold(folded)).toBe(line);
  });
});
