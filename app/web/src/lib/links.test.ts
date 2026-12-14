import { describe, expect, it } from 'vitest';
import { linkLabel, linkLabels, splitLinks } from './links';

describe('linkLabel', () => {
  it('names the site, without the scheme, www or the path', () => {
    expect(linkLabel('https://www.mfa.gov.eg/ar/Offices/Details')).toBe(
      'mfa.gov.eg',
    );
  });

  it('drops a numbered www too', () => {
    expect(linkLabel('https://www2.daad.de/x')).toBe('daad.de');
  });

  it('says when it is a PDF', () => {
    expect(linkLabel('https://kairo.diplo.de/a/b/sheet-data.pdf')).toBe(
      'kairo.diplo.de (PDF)',
    );
  });

  it('calls a map link Google Maps', () => {
    expect(linkLabel('https://www.google.com/maps/place/X')).toBe(
      'Google Maps',
    );
    expect(linkLabel('https://maps.app.goo.gl/abc')).toBe('Google Maps');
  });

  it('numbers two pages on one site', () => {
    expect(
      linkLabels(['https://uni.de/a', 'https://uni.de/b', 'https://other.de/']),
    ).toEqual(['uni.de', 'uni.de 2', 'other.de']);
  });
});

describe('splitLinks', () => {
  const link = (url: string, label: string) => ({ url, label });

  it('keeps the sentence around an address', () => {
    expect(
      splitLinks('(see: http://anabin.kmk.org, search for institutions).'),
    ).toEqual([
      '(see: ',
      link('http://anabin.kmk.org', 'anabin.kmk.org'),
      ', search for institutions).',
    ]);
  });

  it('links a bare address', () => {
    expect(splitLinks('online at zab.kmk.org.')).toEqual([
      'online at ',
      link('https://zab.kmk.org', 'zab.kmk.org'),
      '.',
    ]);
  });

  it('links a bare address inside Arabic text', () => {
    expect(splitLinks('موقع anabin.kmk.org، قسم')).toEqual([
      'موقع ',
      link('https://anabin.kmk.org', 'anabin.kmk.org'),
      '، قسم',
    ]);
  });

  it('leaves a closing bracket outside the address', () => {
    expect(splitLinks('Office (https://a.de/x/375488).')).toEqual([
      'Office (',
      link('https://a.de/x/375488', 'a.de'),
      ').',
    ]);
  });

  it('leaves ordinary text and email addresses alone', () => {
    const text = 'An M.Sc. with 2.5, e.g. from info@uni-x.de';
    expect(splitLinks(text)).toEqual([text]);
  });
});
