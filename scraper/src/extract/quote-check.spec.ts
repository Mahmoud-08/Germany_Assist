import { describe, expect, it } from 'vitest';
import { findQuote } from './quote-check.js';

const html =
  'Admission requirements\nApplicants need an IELTS score\nof at least 6.5.';

describe('findQuote', () => {
  it('finds a quote copied exactly', () => {
    expect(findQuote('Applicants need an IELTS score', html, false)).toEqual({
      found: true,
      pdfPage: null,
    });
  });

  it('treats line breaks and runs of spaces as one space', () => {
    expect(
      findQuote('need an IELTS   score of at least 6.5.', html, false).found,
    ).toBe(true);
  });

  it('does not find a changed number or a paraphrase', () => {
    expect(findQuote('IELTS score of at least 7.0.', html, false).found).toBe(
      false,
    );
    expect(findQuote('Applicants must have IELTS 6.5', html, false).found).toBe(
      false,
    );
  });

  it('is case sensitive (a quote must be copied, not retyped)', () => {
    expect(findQuote('applicants need an ielts score', html, false).found).toBe(
      false,
    );
  });

  it('accepts typographic quotes and dashes written plainly', () => {
    const text = 'Der Abschluss muss „gut“ sein – mindestens 2,5.';
    expect(
      findQuote('Der Abschluss muss "gut" sein - mindestens 2,5.', text, false)
        .found,
    ).toBe(true);
  });

  it('accepts a word broken at a PDF line end, joined in the quote', () => {
    const text = 'Die Kommission des Gemeinsa-\nmen Ausschusses entscheidet.';
    expect(
      findQuote('Die Kommission des Gemeinsamen Ausschusses', text, true).found,
    ).toBe(true);
  });

  it('accepts a real hyphen at a PDF line end, kept in the quote', () => {
    const text = 'Zugang zum Master-\nStudiengang Informatik hat, wer';
    expect(
      findQuote('Zugang zum Master-Studiengang Informatik', text, true).found,
    ).toBe(true);
  });

  it('accepts the line-end hyphen copied as it is stored', () => {
    const text = 'des Gemeinsa-\nmen Ausschusses';
    expect(findQuote('des Gemeinsa- men Ausschusses', text, true).found).toBe(
      true,
    );
  });

  it('gives the PDF page number from the form feeds between pages', () => {
    const pdf = '§ 1 Geltungsbereich\f§ 2 Zugang\nB2 nach GER\f§ 3 Prüfungen';
    expect(findQuote('§ 2 Zugang B2 nach GER', pdf, true)).toEqual({
      found: true,
      pdfPage: 2,
    });
  });

  it('finds a quote across a page break, without a page number', () => {
    const pdf = 'Seite eins endet mit\fdiesem Satz.';
    expect(findQuote('endet mit diesem Satz.', pdf, true)).toEqual({
      found: true,
      pdfPage: null,
    });
  });

  it('never finds an empty quote', () => {
    expect(findQuote('   ', html, false).found).toBe(false);
  });
});
