import { describe, expect, it } from 'vitest';
import { makePdf } from './make-pdf.testing.js';
import { extractPdf, PAGE_BREAK, pdfTextLength } from './pdf.js';

describe('extractPdf', () => {
  it('reads the text and keeps pages apart with a form feed', async () => {
    const pdf = makePdf([
      'Admission requirements: IELTS 6.5',
      'Application deadline 15 July',
    ]);
    const result = await extractPdf(pdf);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pages).toBe(2);
    expect(result.text.split(PAGE_BREAK)).toEqual([
      'Admission requirements: IELTS 6.5',
      'Application deadline 15 July',
    ]);
  });

  it('does not use up the bytes it is given (the job still stores them)', async () => {
    const pdf = makePdf(['Some text on the page']);
    const before = pdf.length;
    await extractPdf(pdf);
    expect(pdf.length).toBe(before);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('gives (almost) no text for a PDF with only blank pages, like a scan', async () => {
    const result = await extractPdf(makePdf(['', '', '']));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pages).toBe(3);
    expect(pdfTextLength(result.text)).toBe(0);
  });

  it('says pdf_unreadable for bytes that are not a PDF', async () => {
    const result = await extractPdf(Buffer.from('this is not a pdf at all'));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure).toBe('pdf_unreadable');
  });
});

describe('pdfTextLength', () => {
  it('does not count the page separators', () => {
    expect(pdfTextLength(`ab${PAGE_BREAK}cd${PAGE_BREAK}`)).toBe(4);
    expect(pdfTextLength(PAGE_BREAK.repeat(29))).toBe(0);
  });
});
