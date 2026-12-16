// Writes an iCalendar (.ics) file (GM-45), the plain-text format Google Calendar, Outlook and
// phones import (RFC 5545). Only all-day events. Pure: the caller passes the time.

export interface CalendarEvent {
  uid: string; // stays the same between exports, so a calendar can recognise the event
  date: string; // 'YYYY-MM-DD'
  summary: string;
  description: string; // may contain line breaks
}

// In a text value, backslash, semicolon, comma and line break have a special meaning.
function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

// A line may be at most 75 BYTES; a longer one continues on the next line after one space.
// We count bytes and walk whole characters, so an Arabic letter (2 bytes) is never cut in half.
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // the leading space counts too
    if (size + bytes > limit) {
      parts.push(part);
      part = '';
      size = 0;
    }
    part += char;
    size += bytes;
  }
  parts.push(part);
  return parts.join('\r\n ');
}

const compact = (date: string) => date.replaceAll('-', '');

// An all-day event's end is the day AFTER it (the end is not part of the event).
function nextDay(date: string): string {
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000);
  return next.toISOString().slice(0, 10);
}

export function toIcs(events: CalendarEvent[], now: Date): string {
  // '20261216T093000Z': when this file was made. Every event must carry it.
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Germany_Assist//Timeline//EN',
    'CALSCALE:GREGORIAN',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.date)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(e.date))}`,
      `SUMMARY:${escapeText(e.summary)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      'TRANSP:TRANSPARENT', // does not mark you as busy that day
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  // The format wants Windows-style line ends (CR LF).
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

// Hands the text to the browser as a downloaded file.
export function downloadIcs(filename: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'text/calendar;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
