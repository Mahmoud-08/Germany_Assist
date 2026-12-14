import { describe, expect, it } from 'vitest';
import { looksLikePdf, renderedResponse } from './browser.js';

describe('looksLikePdf', () => {
  it('sends .pdf addresses past Chrome (its viewer is not the file)', () => {
    expect(looksLikePdf('https://uni.example/docs/SPO_2023.PDF')).toBe(true);
    expect(looksLikePdf('https://uni.example/a.pdf?download=1')).toBe(true);
    expect(looksLikePdf('https://uni.example/pdf-overview')).toBe(false);
    expect(looksLikePdf('not a url')).toBe(false);
  });
});

describe('renderedResponse', () => {
  it('carries the address Chrome ended up at', async () => {
    const res = renderedResponse(
      '<p>hi</p>',
      200,
      'text/html',
      'https://uni.example/final',
    );
    expect(res.url).toBe('https://uni.example/final');
    expect(await res.text()).toBe('<p>hi</p>');
  });
});
