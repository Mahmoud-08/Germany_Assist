import { describe, expect, it } from 'vitest';
import {
  MAX_LINKS_PER_PAGE,
  registrableDomain,
  scoreLink,
  selectLinks,
} from './links.js';

const PAGE = 'https://www.oth-regensburg.de/en/master/mem';
const link = (href: string, label = '') => ({ href, label });
const hrefs = (links: ReturnType<typeof selectLinks>) =>
  links.map((l) => l.href);

describe('registrableDomain', () => {
  it('keeps the last two labels', () => {
    expect(registrableDomain('www.oth-regensburg.de')).toBe(
      'oth-regensburg.de',
    );
    expect(registrableDomain('cdn.hs-heilbronn.de')).toBe('hs-heilbronn.de');
    expect(registrableDomain('uni-assist.de')).toBe('uni-assist.de');
    expect(registrableDomain('WWW.TH-DEG.DE.')).toBe('th-deg.de');
  });

  it('leaves an IP address or a single-word host alone', () => {
    expect(registrableDomain('127.0.0.1')).toBe('127.0.0.1');
    expect(registrableDomain('localhost')).toBe('localhost');
  });
});

describe('scoreLink: what is followed', () => {
  it('follows a PDF whose name says admission (real example, OTH Regensburg)', () => {
    const r = scoreLink(
      link(
        'https://www.oth-regensburg.de/fileadmin/Bereiche/Fakultaet_ANK/MEM_Admission_FAQs_.pdf',
        'MEM_Admission_FAQs_.pdf (PDF | 134 KB)',
      ),
      PAGE,
    );
    expect(r).not.toBeNull();
    expect(r!.matched).toContain('admission');
  });

  it('follows a regulation in German and in English, with umlauts', () => {
    expect(
      scoreLink(
        link('https://www.oth-regensburg.de/x', 'Prüfungsordnung'),
        PAGE,
      ),
    ).not.toBeNull();
    expect(
      scoreLink(
        link(
          'https://www.oth-regensburg.de/x',
          'Study and Examination Regulations',
        ),
        PAGE,
      ),
    ).not.toBeNull();
  });

  it('follows the SPO even when it is glued into a file name', () => {
    const r = scoreLink(
      link(
        'https://cdn.hs-heilbronn.de/58dd/SPO-AT-MA-3sem_2025-07-25_redAend_2025-12-01.pdf',
        'Study and Examination Regulations in German - general section',
      ),
      'https://www.hs-heilbronn.de/en/at',
    );
    expect(r).not.toBeNull();
    expect(r!.matched).toContain('spo');
  });

  it('follows a link that says only "Apply" (real example, master-geoinformatics.com)', () => {
    expect(
      scoreLink(
        link('https://master-geoinformatics.com/apply', 'Apply'),
        'https://master-geoinformatics.com/',
      ),
    ).not.toBeNull();
  });

  it('follows uni-assist, on its own domain', () => {
    expect(
      scoreLink(
        link(
          'https://www.uni-assist.de/en/how-to-apply/',
          'Apply via uni-assist',
        ),
        PAGE,
      ),
    ).not.toBeNull();
  });

  it('keeps a link that says both Master and Bachelor', () => {
    expect(
      scoreLink(
        link(
          'https://www.oth-regensburg.de/x',
          'Master: Bachelor degree requirements',
        ),
        PAGE,
      ),
    ).not.toBeNull();
  });

  it('puts a PDF above a page with the same keywords', () => {
    const chosen = selectLinks(
      [
        link('https://www.oth-regensburg.de/admission', 'Admission'),
        link('https://www.oth-regensburg.de/files/admission.pdf', 'Admission'),
      ],
      PAGE,
    );
    expect(hrefs(chosen)[0]).toBe(
      'https://www.oth-regensburg.de/files/admission.pdf',
    );
  });
});

describe('scoreLink: what is not followed', () => {
  const cases: [string, string, string][] = [
    [
      'a module handbook, even with SPO in its name',
      'https://www.thi.de/fileadmin/Modulhandbuch/MHBuch_M-Res_SPO_2024.pdf',
      'Module Handbook Master RES WS 2026_27 (pdf)',
    ],
    [
      'a Bachelor page',
      'https://www.th-luebeck.de/studium/bewerbung/bachelor-studiengaenge/',
      'Bachelor - Bewerbung',
    ],
    [
      'a B.Sc. page (the address says bsc)',
      'https://academics.nat.tum.de/en/bsc/chemical-engineering/admission',
      'Admission',
    ],
    [
      'housing, found on a real admission path',
      'https://mastersc.iwr.uni-heidelberg.de/application-admission/housing-in-heidelberg',
      'Housing in Heidelberg',
    ],
    [
      'expired regulations',
      'https://academics.nat.tum.de/en/bsc/lc/archiv/auslauf',
      'Ausgelaufene Prüfungsordnungen',
    ],
    [
      'an exam timetable',
      'https://www.hs-coburg.de/wp-content/uploads/Studien_Pruefungsplan-AD.pdf',
      'study and examination plan',
    ],
    ['the imprint', 'https://www.oth-regensburg.de/impressum', 'Impressum'],
    ['the privacy page', 'https://www.oth-regensburg.de/p', 'Datenschutz'],
    [
      'a link with no requirement word',
      'https://www.oth-regensburg.de/a',
      'Our laboratories',
    ],
    ['one weak word only', 'https://www.oth-regensburg.de/a', 'Language lab'],
    ['a picture', 'https://www.oth-regensburg.de/admission.jpg', 'Admission'],
    [
      'a Word file',
      'https://www.oth-regensburg.de/admission.docx',
      'Admission',
    ],
    ['an e-mail address', 'mailto:admission@oth-regensburg.de', 'Admission'],
    ['another university', 'https://www.tum.de/admission', 'Admission'],
    [
      'a look-alike domain',
      'https://oth-regensburg.de.evil.com/admission',
      'Admission',
    ],
    [
      'the page itself',
      'https://www.oth-regensburg.de/en/master/mem#admission',
      'Admission',
    ],
  ];
  it.each(cases)('skips %s', (_name, href, label) => {
    expect(scoreLink(link(href, label), PAGE)).toBeNull();
  });
});

describe('selectLinks', () => {
  it('lists each address once, best first, without fragments', () => {
    const chosen = selectLinks(
      [
        link('https://www.oth-regensburg.de/a#top', 'Admission requirements'),
        link('https://www.oth-regensburg.de/a', 'Admission requirements'),
        link('https://www.oth-regensburg.de/b', 'Application'),
      ],
      PAGE,
    );
    expect(hrefs(chosen)).toEqual([
      'https://www.oth-regensburg.de/a',
      'https://www.oth-regensburg.de/b',
    ]);
  });

  it(`keeps at most ${MAX_LINKS_PER_PAGE} and always the same ones`, () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      link(`https://www.oth-regensburg.de/admission-${i}`, `Admission ${i}`),
    );
    const first = selectLinks(many, PAGE);
    const again = selectLinks([...many].reverse(), PAGE);
    expect(first).toHaveLength(MAX_LINKS_PER_PAGE);
    expect(hrefs(again)).toEqual(hrefs(first));
  });
});
