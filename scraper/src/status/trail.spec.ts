import { describe, expect, it } from 'vitest';
import { formatTrail, type TrailPage } from './trail.js';

const p = (id: string, over: Partial<TrailPage> = {}): TrailPage => ({
  id,
  url: `https://uni.example/${id}`,
  status: 'fetched',
  failure: null,
  isPdf: false,
  origin: 'fetch',
  ...over,
});

describe('formatTrail', () => {
  it('writes the clicks from the website to each page, two steps deep', () => {
    const pages = new Map([
      ['root', p('root')],
      ['adm', p('adm', { origin: 'browser' })],
      ['spo', p('spo', { isPdf: true })],
      ['faq', p('faq', { status: 'failed', failure: 'robots_disallowed' })],
    ]);
    const text = formatTrail(
      {
        daadRef: '8977',
        name: 'AI',
        university: 'OTH',
        root: pages.get('root')!,
      },
      pages,
      [
        { from: 'root', to: 'adm', label: 'Admission' },
        { from: 'adm', to: 'spo', label: 'Study regulations' },
        { from: 'root', to: 'faq', label: 'FAQ' },
        { from: 'adm', to: 'root', label: 'Home' }, // back to the start: shown once only
      ],
    );
    expect(text).toBe(
      [
        '## OTH: AI (DAAD 8977)',
        '',
        '1. Program website: page https://uni.example/root (stored)',
        '   - clicked "Admission" → page https://uni.example/adm (stored, read in Chrome)',
        '     - then clicked "Study regulations" → PDF https://uni.example/spo (stored)',
        '   - clicked "FAQ" → page https://uni.example/faq (FAILED: robots_disallowed)',
        '',
      ].join('\n'),
    );
  });

  it('says so when there is no website', () => {
    expect(
      formatTrail(
        { daadRef: null, name: 'X', university: 'U', root: null },
        new Map(),
        [],
      ),
    ).toMatch(/No program website stored/);
  });
});
