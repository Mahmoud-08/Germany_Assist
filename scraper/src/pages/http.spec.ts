import { describe, expect, it } from 'vitest';
import { fetchPage, kindOf, MAX_BYTES, MAX_PDF_BYTES } from './http.js';

const answer = (
  body: Uint8Array<ArrayBuffer> | string,
  contentType: string,
  url = '',
) => {
  const res = new Response(body, {
    status: 200,
    headers: { 'content-type': contentType },
  });
  if (url) Object.defineProperty(res, 'url', { value: url });
  return () => Promise.resolve(res);
};

describe('kindOf', () => {
  it('knows web pages and PDFs by content type', () => {
    expect(kindOf('text/html; charset=utf-8', 'https://x.de/a')).toBe('html');
    expect(kindOf('application/xhtml+xml', 'https://x.de/a')).toBe('html');
    expect(kindOf('application/pdf', 'https://x.de/a')).toBe('pdf');
  });

  it('takes a generic download as a PDF only when the address says .pdf', () => {
    expect(kindOf('application/octet-stream', 'https://x.de/spo.PDF')).toBe(
      'pdf',
    );
    expect(
      kindOf('application/octet-stream', 'https://x.de/spo.zip'),
    ).toBeNull();
  });

  it('does not read Word files or images', () => {
    expect(
      kindOf(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'https://x.de/a.docx',
      ),
    ).toBeNull();
    expect(kindOf('image/png', 'https://x.de/a.png')).toBeNull();
  });
});

describe('fetchPage with PDFs', () => {
  it('returns a PDF with its kind', async () => {
    const out = await fetchPage(
      'https://x.de/spo.pdf',
      answer(new Uint8Array(Buffer.from('%PDF-1.4 hello')), 'application/pdf'),
    );
    expect(out.ok && out.kind).toBe('pdf');
  });

  it('gives a PDF more room than a web page', async () => {
    const big = new Uint8Array(MAX_BYTES + 1024);
    const pdf = await fetchPage(
      'https://x.de/a.pdf',
      answer(big, 'application/pdf'),
    );
    expect(pdf.ok).toBe(true);
    const page = await fetchPage('https://x.de/a', answer(big, 'text/html'));
    expect(page.ok).toBe(false);
    expect(!page.ok && page.failure).toBe('too_large');
  });

  it('refuses a PDF above its own limit', async () => {
    const out = await fetchPage(
      'https://x.de/a.pdf',
      answer(new Uint8Array(MAX_PDF_BYTES + 1024), 'application/pdf'),
    );
    expect(!out.ok && out.failure).toBe('too_large');
  });

  it('still says unsupported_type for a Word file', async () => {
    const out = await fetchPage(
      'https://x.de/a.docx',
      answer('x', 'application/vnd.ms-word'),
    );
    expect(!out.ok && out.failure).toBe('unsupported_type');
  });
});
