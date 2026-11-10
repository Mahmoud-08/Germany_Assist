import { extractText, getDocumentProxy } from 'unpdf';
import type { Failure } from './types.js';

// Separates two pages in the stored text. A form feed never appears in normal text, so a later step
// can split on it to find the page number of a quote (the research prompt asks for page numbers).
export const PAGE_BREAK = '\f';
// A PDF with more pages than this is a book (module handbook, collected statutes), not a regulation.
export const MAX_PDF_PAGES = 400;

export type PdfResult =
  { ok: true; text: string; pages: number } | ({ ok: false } & Failure);

// How many characters of real text a PDF gave, not counting the page separators (a scanned
// 30-page PDF is 29 separators and nothing else).
export function pdfTextLength(text: string): number {
  return text.replaceAll(PAGE_BREAK, '').length;
}

// Same cleaning as for web pages: one trimmed line per line, no empty lines.
function cleanPage(raw: string): string {
  return raw
    .replaceAll('\u0000', '') // Postgres text cannot hold a NUL character
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

// Reads the text layer of a PDF. A scanned PDF has none: that is not an error here, it just comes
// back with (almost) no text and the job decides (`pdf_no_text`). Never throws.
export async function extractPdf(body: Buffer): Promise<PdfResult> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    // pdf.js takes over the bytes it is given (the buffer is detached afterwards), and the job still
    // needs the original to store it, so it gets a copy.
    pdf = await getDocumentProxy(new Uint8Array(body));
    if (pdf.numPages > MAX_PDF_PAGES) {
      return {
        ok: false,
        failure: 'too_large',
        detail: `${pdf.numPages} pages (limit ${MAX_PDF_PAGES})`,
      };
    }
    const { text, totalPages } = await extractText(pdf);
    return {
      ok: true,
      text: text.map(cleanPage).join(PAGE_BREAK).trim(),
      pages: totalPages,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      failure: 'pdf_unreadable',
      detail: message.slice(0, 200),
    };
  } finally {
    // Frees the memory pdf.js holds for this document.
    await pdf?.loadingTask.destroy().catch(() => undefined);
  }
}
