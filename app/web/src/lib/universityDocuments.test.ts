import { describe, expect, it } from 'vitest';
import type { DocumentItem } from '../api/client';
import { documentLabel, groupDocuments, pdfPageNote } from './universityDocuments';

const item = (kind: string, status: DocumentItem['status'], name: string | null = null): DocumentItem => ({
  kind,
  name,
  status,
  sources: [],
});

describe('groupDocuments', () => {
  it('shows required, optional, unclear, not required in that order; not stated apart', () => {
    const { shown, notStated } = groupDocuments(
      [item('gre_gmat', 'not_required'), item('aps', 'not_stated'), item('cv', 'required'), item('passport', 'unclear')],
      [item('other', 'optional', 'Portfolio'), item('other', 'required', 'Essay')],
    );
    expect(shown.map(documentLabel)).toEqual(['CV', 'Essay', 'Portfolio', 'Passport', 'GRE / GMAT']);
    expect(notStated.map(documentLabel)).toEqual(['APS certificate']);
  });
});

describe('labels', () => {
  it('uses the page name for extra items and a PDF page note', () => {
    expect(documentLabel(item('other', 'required', 'Portfolio'))).toBe('Portfolio');
    expect(pdfPageNote(12)).toBe(' (PDF page 12)');
    expect(pdfPageNote(null)).toBe('');
  });
});
