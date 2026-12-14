import type { DocumentItem, DocumentItemStatus } from '../api/client';

// GM-68: labels and order for the "Additional documents" section. Kept apart from the component so
// the rules can be tested without a browser.

export const DOCUMENT_LABEL: Record<string, string> = {
  degree_certificate: 'Degree certificate',
  transcript: 'Transcript of records',
  english_proof: 'English language certificate',
  german_proof: 'German language certificate',
  aps: 'APS certificate',
  uni_assist_vpd: 'uni-assist / VPD',
  gre_gmat: 'GRE / GMAT',
  cv: 'CV',
  motivation_letter: 'Motivation letter',
  recommendation: 'Recommendation letters',
  module_descriptions: 'Module descriptions',
  ects_rules: 'ECTS / credit proof',
  work_experience: 'Work experience',
  aptitude_test_interview: 'Aptitude test or interview',
  application_fee: 'Application fee',
  certified_copies_translations: 'Certified copies and translations',
  passport: 'Passport',
};

export const DOCUMENT_STATUS_LABEL: Record<DocumentItemStatus, string> = {
  required: 'Required',
  optional: 'Optional',
  not_required: 'Not required',
  unclear: 'Unclear, check with the university',
  not_stated: 'Not stated',
};

// The owner's order: Required, then Not required, then Not stated (collapsed). Optional sits with
// the required ones (the student may still want it); unclear before "not required" (it needs action).
const ORDER: DocumentItemStatus[] = [
  'required',
  'optional',
  'unclear',
  'not_required',
  'not_stated',
];

export function documentLabel(item: DocumentItem): string {
  return item.name ?? DOCUMENT_LABEL[item.kind] ?? item.kind;
}

// The items to show openly, in order, and the "not stated" ones for the collapsed list. Extra items
// (outside the standard 17) come after the standard ones of the same status.
export function groupDocuments(items: DocumentItem[], extras: DocumentItem[]) {
  const all = [...items, ...extras];
  const shown = ORDER.filter((s) => s !== 'not_stated').flatMap((status) =>
    all.filter((i) => i.status === status),
  );
  return { shown, notStated: all.filter((i) => i.status === 'not_stated') };
}

// "page 12" for a fact read from a PDF, so the student can find the sentence.
export function pdfPageNote(pdfPage: number | null): string {
  return pdfPage === null ? '' : ` (PDF page ${pdfPage})`;
}
