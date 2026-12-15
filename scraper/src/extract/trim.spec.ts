import { describe, expect, it } from 'vitest';
import { isModuleHandbook, splitSections, trimPage } from './trim.js';

const pdf = (text: string, url = 'https://x/doc.pdf') => ({
  url,
  isPdf: true,
  text,
});

const REGULATION = [
  'Studien- und Prüfungsordnung für den Masterstudiengang Informatik',
  '§ 1 Geltungsbereich',
  'Diese Ordnung gilt für den Masterstudiengang.',
  '§ 2 Zugangsvoraussetzungen',
  'Voraussetzung ist ein Bachelorabschluss mit 180 ECTS.',
  '§ 3 Prüfungsausschuss',
  'Der Prüfungsausschuss besteht aus fünf Mitgliedern.',
  '§ 4 Wiederholung von Prüfungen',
  'Eine nicht bestandene Prüfung kann zweimal wiederholt werden.',
  '§ 5 Masterarbeit',
  'Die Masterarbeit umfasst 30 Leistungspunkte.',
  '§ 6 Bewerbungsunterlagen',
  'Der Bewerbung sind ein Lebenslauf und ein IELTS-Zeugnis beizufügen.',
].join('\n');

describe('trimPage', () => {
  it('keeps a web page whole', () => {
    const page = { url: 'https://x/', isPdf: false, text: '§ 1 a\n§ 2 b' };
    expect(trimPage(page)).toEqual({ kind: 'kept', text: page.text });
  });

  it('keeps the title and the admission sections of a regulation, drops the rest', () => {
    const result = trimPage(pdf(REGULATION));
    expect(result.kind).toBe('trimmed');
    if (result.kind !== 'trimmed') return;
    expect(result.text).toContain('Studien- und Prüfungsordnung');
    expect(result.text).toContain(
      'Voraussetzung ist ein Bachelorabschluss mit 180 ECTS.',
    );
    // Kept for what its text names (CV, IELTS), whatever the title.
    expect(result.text).toContain('Lebenslauf und ein IELTS-Zeugnis');
    expect(result.text).not.toContain('Wiederholung');
    expect(result.text).not.toContain('Masterarbeit umfasst');
    expect(result.text).toContain('left out');
    expect([result.sectionsKept, result.sectionsDropped]).toEqual([2, 4]);
  });

  it('keeps every kept sentence as written, so its quote is still found', () => {
    const result = trimPage(pdf(REGULATION));
    if (result.kind !== 'trimmed') throw new Error('expected trimmed');
    for (const line of [
      '§ 2 Zugangsvoraussetzungen\nVoraussetzung ist ein Bachelorabschluss mit 180 ECTS.',
    ])
      expect(result.text).toContain(line);
  });

  it('keeps a PDF whole when it has too few sections to split safely', () => {
    const text = 'Flyer\n§ 1 Zugang\nIELTS 6.5\n§ 2 Prüfungen\nZwei Versuche.';
    expect(trimPage(pdf(text))).toEqual({ kind: 'kept', text });
  });

  it('drops a module handbook whole', () => {
    expect(
      trimPage(pdf('Modulhandbuch Master Maschinenbau\nModul 1: Mathematik')),
    ).toEqual({ kind: 'dropped', reason: 'module_handbook' });
  });

  it('reads a handbook that carries the admission requirements', () => {
    expect(
      isModuleHandbook(
        'https://x/mhb.pdf',
        'Module handbook\nAdmission requirements: a bachelor in CS.',
      ),
    ).toBe(false);
  });

  it('never takes a regulation that names the handbook for a handbook', () => {
    // GM-68: an SPO "Satzung" naming the Modulhandbuch on its first page lost its rules.
    expect(
      isModuleHandbook(
        'https://x/2026_SPO_MA_Satzung.pdf',
        'Satzung über die Studien- und Prüfungsordnung\nDie Module sind im Modulhandbuch beschrieben.',
      ),
    ).toBe(false);
  });
});

describe('bot walls', () => {
  it('drops an anti-bot page instead of reading it', () => {
    const wall =
      "Making sure you're not a bot! Loading... Anubis could not load its JavaScript.";
    expect(
      trimPage({
        url: 'https://www.ai.study.fau.eu/',
        isPdf: false,
        text: wall,
      }),
    ).toEqual({
      kind: 'dropped',
      reason: 'bot_wall',
    });
  });

  it('reads a long real page that only mentions a captcha', () => {
    const text = `Apply online. Please verify you are human with the captcha.\n${'Admission requirements. '.repeat(200)}`;
    expect(trimPage({ url: 'https://x/', isPdf: false, text }).kind).toBe(
      'kept',
    );
  });
});

describe('splitSections', () => {
  it('starts a section at §, Anlage and Section headings', () => {
    expect(
      splitSections('Title\n§ 1 A\ntext\nAnlage 1 B\nSection 3 C').map(
        (s) => s.split('\n')[0],
      ),
    ).toEqual(['Title', '§ 1 A', 'Anlage 1 B', 'Section 3 C']);
  });
});
