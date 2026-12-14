import { describe, expect, it } from 'vitest';
import { parseDropName, storeDrop, type DropStore } from './drop.js';
import type { NewVersion, PageRow } from './store.js';

describe('parseDropName', () => {
  it('reads a DAAD number or a page id, and html or pdf', () => {
    expect(parseDropName('8977.html')).toEqual({ ref: '8977', kind: 'html' });
    expect(parseDropName('8977.HTM')).toEqual({ ref: '8977', kind: 'html' });
    const id = '1abe6f5a-b14a-4d5e-8eee-233092c2b783';
    expect(parseDropName(`${id}.pdf`)).toEqual({ ref: id, kind: 'pdf' });
  });

  it('refuses other names, so a stray file is never stored', () => {
    for (const f of [
      '8977.docx',
      'OTH.html',
      '8977 (1).html',
      'notes.txt',
      '.html',
    ])
      expect(parseDropName(f)).toBeNull();
  });
});

describe('storeDrop', () => {
  const website: PageRow = {
    id: 'p1',
    url: 'https://uni.example/master/',
    host: 'uni.example',
    status: 'failed',
    failure: 'robots_disallowed',
    attempts: 1,
    depth: 0,
  };
  function fakeStore() {
    const saved: NewVersion[] = [];
    const store: DropStore = {
      getById: () => Promise.resolve(null),
      programWebsitePage: (ref) =>
        Promise.resolve(ref === '8977' ? website : null),
      saveVersion: (_id, v) => {
        saved.push(v);
        return Promise.resolve(true);
      },
      ensureLinkedPages: () => Promise.resolve([]),
      addLinks: () => Promise.resolve(0),
    };
    return { store, saved };
  }
  const html = (text: string) =>
    Buffer.from(
      `<html><head><title>Master</title></head><body><main><p>${text}</p></main></body></html>`,
    );

  it('stores a saved page as a version marked manual', async () => {
    const { store, saved } = fakeStore();
    const out = await storeDrop(
      store,
      { ref: '8977', kind: 'html' },
      html(
        'Admission requirements: a bachelor degree with 180 ECTS. '.repeat(10),
      ),
    );
    expect(out).toMatchObject({ ok: true, isNew: true });
    expect(saved[0]).toMatchObject({ origin: 'manual', finalUrl: website.url });
  });

  it('refuses a page with almost no text, and an unknown program', async () => {
    const { store, saved } = fakeStore();
    expect(
      await storeDrop(store, { ref: '8977', kind: 'html' }, html('Loading...')),
    ).toMatchObject({ ok: false });
    expect(
      await storeDrop(store, { ref: '1', kind: 'html' }, html('x')),
    ).toMatchObject({ ok: false });
    expect(saved).toEqual([]);
  });
});
