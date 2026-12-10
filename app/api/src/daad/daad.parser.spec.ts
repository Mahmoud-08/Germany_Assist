// The pages are copyrighted and never committed, so these tests use small hand-made pages that
// have the same structure as the real ones (labelled <dt>/<dd> fields, a header, a contact link).
import {
  groupOf,
  MAX_QUOTE,
  parseDaadPage,
  shorten,
  shortenAround,
} from './daad.parser';

const field = (label: string, value: string) =>
  `
<dt class="c-description-list__content">
${label}
</dt>
<dd class="c-description-list__content mb-0">
${value}
</dd>
`;

// `contact` is extra HTML for the contact box (GM-65: university link, "Email" button).
function page(fields: Record<string, string> = {}, contact = ''): string {
  const rows = Object.entries(fields)
    .map(([label, value]) => field(label, value))
    .join('');
  return `<html><body>
    <h2 class="c-banner-image__title"> International Programmes 2026/2027 </h2>
    <h2 class="c-detail-header__title"><span>Test Program</span><span>Test Program</span></h2>
    <h3 class="c-detail-header__subtitle"> Test University <span class="c-detail-header__info"> • Testville </span></h3>
    <dl class="c-description-list">${rows}</dl>
    <dl><dt class="c-contact__web">Web:</dt><dd><a href="https://example.org/program">Course website</a></dd></dl>
    ${contact}
  </body></html>`;
}

// The contact box as DAAD writes it: the university's name links to its homepage, and two
// buttons with the same class (course website, email).
const contactBox = (email = 'mailto:master@test-university.de') => `
  <a class="c-contact__link" href="https://www.test-university.de">Test University</a>
  ${email ? `<a href="${email}" class="btn btn-primary btn-block c-contact__link writeEmail">Email</a>` : ''}
  <a href="https://www.test-university.de/all-courses" class="btn btn-primary btn-block c-contact__link visitCourseWebsite">Course website</a>`;

const parse = (fields: Record<string, string> = {}) =>
  parseDaadPage(page(fields), 'test.html');

const period = (group: string, semester: string, dates: string) =>
  `The following is valid for applicants from: ${group} <br> For the ${semester} semester: <br> ${dates}`;

describe('program basics', () => {
  it('reads name, university, city, edition, website and the plain fields', () => {
    const p = parse({
      Degree: 'Master of Science',
      'Teaching language': '<ul><li>English</li><li>German</li></ul>',
      'Full-time / part-time':
        '<ul><li>full-time</li><li>part-time (study alongside work)</li></ul>',
      Beginning: 'Winter and summer semester',
      'Programme duration': '4 semesters',
      'Joint degree / double degree programme': 'Yes',
      "Combined Master's degree / PhD programme": 'No',
    });
    expect(p).toMatchObject({
      name: 'Test Program',
      universityName: 'Test University',
      universityCity: 'Testville',
      edition: '2026/2027',
      degreeType: 'Master of Science',
      teachingLanguages: ['English', 'German'],
      studyModes: ['full_time', 'part_time'],
      startTerms: ['winter', 'summer'],
      durationSemesters: 4,
      officialUrl: 'https://example.org/program',
      extra: { jointDegree: true, combinedMasterPhd: false },
      problems: [],
    });
  });

  it('leaves several durations empty instead of guessing one', () => {
    expect(
      parse({ 'Programme duration': '3 semesters, 6 semesters' })
        .durationSemesters,
    ).toBeNull();
  });

  it('falls back to a plain degree label when the page has none', () => {
    expect(parse().degreeType).toBe("Master's degree");
  });
});

describe('contact details (GM-65)', () => {
  const withContact = (box: string) =>
    parseDaadPage(page({}, box), 'test.html');

  it("reads the university's homepage from its name, not from a button", () => {
    const p = withContact(contactBox());
    expect(p.universityWebsite).toBe('https://www.test-university.de');
    // The program's own website is still the "Web:" link.
    expect(p.officialUrl).toBe('https://example.org/program');
  });

  it("reads the program's contact email into extra", () => {
    expect(withContact(contactBox()).extra.contactEmail).toBe(
      'master@test-university.de',
    );
  });

  it('has no email and no homepage when the page has none (never guessed)', () => {
    const p = parse();
    expect(p.universityWebsite).toBeNull();
    expect(p.extra).not.toHaveProperty('contactEmail');
    expect(withContact(contactBox('')).extra).not.toHaveProperty(
      'contactEmail',
    );
  });

  it('ignores a mailto link that is not one plain address', () => {
    for (const odd of [
      'mailto:a@x.de,b@x.de',
      'mailto:master@test.de?subject=Hello',
      'mailto:',
      'mailto:not-an-address',
    ])
      expect(withContact(contactBox(odd)).extra).not.toHaveProperty(
        'contactEmail',
      );
  });
});

describe('language levels', () => {
  const english = (value: string) =>
    parse({ 'English language skills': value }).requirements.find(
      (r) => r.type === 'english_level',
    )!;

  it('"No minimum" means the program does not require it', () => {
    const row = parse({
      'German language skills': 'No minimum language level required',
    }).requirements[0];
    expect(row).toMatchObject({
      type: 'german_level',
      status: 'no',
      isCheckable: true,
    });
  });

  it('"No minimum (proficiency assessment ...)" is a requirement without a level, not "none"', () => {
    const row = english(
      'No minimum language level required (proficiency assessment via test or interview)',
    );
    expect(row).toMatchObject({ status: 'yes', isCheckable: false });
  });

  it('a level with a certificate is checkable and keeps the test list with section scores', () => {
    const row = english(
      `<b>B2</b> required, please provide an official language certificate, e.g.:
       <ul><li>Cambridge English Qualifications: B2 First</li>
       <li>TOEFL iBT (since 2026): 4.5</li>
       <li style="list-style-type: none;">Reading: 4</li><li style="list-style-type: none;">Writing: 4.5</li>
       <li>IELTS Academic: 6.0</li><li>Goethe-Zertifikat B2</li></ul>`,
    );
    expect(row).toMatchObject({ status: 'yes', isCheckable: true });
    expect(row.value).toEqual({
      cefr: 'B2',
      accepted: [
        { test: 'Cambridge English Qualifications', level: 'B2 First' },
        {
          test: 'TOEFL iBT (since 2026)',
          overall: 4.5,
          sections: { reading: 4, writing: 4.5 },
        },
        { test: 'IELTS Academic', overall: 6 },
        { test: 'Goethe-Zertifikat B2' },
      ],
    });
  });

  it('a level that is only recommended, or proved another way, is not checkable', () => {
    for (const text of [
      'A2 required/recommended, no proof required',
      'B2 required, proof via placement test/interview',
      'C1 required/recommended, please provide an official language certificate',
    ]) {
      expect(english(text)).toMatchObject({
        status: 'yes',
        isCheckable: false,
      });
    }
  });

  it('a wording we do not know is unknown and reported', () => {
    const p = parse({ 'English language skills': 'Fluent speakers only' });
    expect(p.requirements[0]).toMatchObject({
      status: 'unknown',
      isCheckable: false,
    });
    expect(p.problems.join()).toContain(
      'English language skills: wording not recognised',
    );
  });
});

describe('applicant groups', () => {
  it.each([
    ['all countries', 'all'],
    ['non-EU countries', 'non_eu'],
    ['non-EU countries Switzerland United Kingdom', 'non_eu'],
    ['EU countries', 'eu'],
    ['EU countries Iceland Norway Liechtenstein', 'eu'],
    ['EU countries non-EU countries', 'all'],
    ['somewhere else', null],
  ])('%s -> %s', (text, group) => {
    expect(groupOf(text)).toBe(group);
  });
});

describe('fees', () => {
  const tuition = (value: string) =>
    parse({ 'Tuition fees per semester': value }).fees.filter(
      (f) => f.kind === 'tuition',
    );
  const contribution = (value: string) =>
    parse({ 'Semester contribution': value }).fees.find(
      (f) => f.kind === 'semester_contribution',
    )!;

  it('"None" is no tuition', () => {
    expect(tuition('None')).toMatchObject([
      { status: 'no', applicantGroup: 'all' },
    ]);
  });

  it('"Varied" is unknown, never "none"', () => {
    expect(tuition('Varied')).toMatchObject([{ status: 'unknown' }]);
  });

  it('reads one amount per applicant group, with a quote that contains the amount', () => {
    const rows = tuition(
      `The following tuition fees apply for applicants from: EU countries <br><b>0 EUR</b>
       The following tuition fees apply for applicants from: non-EU countries <br><b>1,500 EUR</b>`,
    );
    expect(rows).toMatchObject([
      { status: 'no', applicantGroup: 'eu' },
      {
        status: 'yes',
        applicantGroup: 'non_eu',
        amount: '1500',
        currency: 'EUR',
        per: 'semester',
      },
    ]);
    expect(rows[1].quote).toContain('1,500 EUR');
  });

  it('a tuition wording we cannot read becomes unknown and is reported', () => {
    const p = parse({ 'Tuition fees per semester': 'Please ask us' });
    expect(p.fees).toMatchObject([{ status: 'unknown' }]);
    expect(p.problems.join()).toContain('tuition wording not recognised');
  });

  it('semester contribution: none, one amount, several, included', () => {
    expect(contribution('None')).toMatchObject({ status: 'no' });
    expect(contribution('Approx. 200 EUR per semester')).toMatchObject({
      status: 'yes',
      amount: '200',
      isApproximate: true,
      per: 'semester',
    });
    expect(
      contribution(
        'Student union 82 EUR per semester, transport ticket 190 EUR per semester',
      ),
    ).toMatchObject({
      status: 'yes',
    });
    expect(
      contribution(
        'Student union 82 EUR per semester, transport ticket 190 EUR per semester',
      ).amount,
    ).toBeUndefined();
    expect(contribution('Included in tuition fees')).toMatchObject({
      status: 'unknown',
    });
  });

  it('an amount that is not per semester stays unknown', () => {
    expect(contribution('The fee is 300 EUR per year.')).toMatchObject({
      status: 'unknown',
    });
  });

  it('keeps the amount in the quote even when it sits late in a long text', () => {
    const long = `${'The university is a public university and charges no tuition. '.repeat(8)}The fee is 391.80 EUR per semester.`;
    const fee = contribution(long);
    expect(fee.amount).toBe('391.8');
    expect(fee.quote).toContain('391.80 EUR');
    expect(fee.quote.length).toBeLessThanOrEqual(MAX_QUOTE + 250);
  });
});

describe('deadlines and route', () => {
  const apply = (value: string, links = '') => ({
    'Submit application via': `${value} ${links}`,
  });

  it('reads a date range for each group and semester, month and day only', () => {
    const p = parse({
      Beginning: 'Winter and summer semester',
      'Application periods': [
        period('EU countries', 'winter', '1 March - 15 August'),
        period('non-EU countries', 'winter', '1 March - 15 July 2027'),
      ].join('<hr>'),
    });
    expect(p.deadlines).toMatchObject([
      {
        intake: 'winter',
        applicantGroup: 'eu',
        opensMonth: 3,
        opensDay: 1,
        closesMonth: 8,
        closesDay: 15,
      },
      {
        intake: 'winter',
        applicantGroup: 'non_eu',
        opensMonth: 3,
        opensDay: 1,
        closesMonth: 7,
        closesDay: 15,
      },
    ]);
  });

  it('reads "until" as a closing date only', () => {
    const p = parse({
      'Application periods': period(
        'all countries',
        'summer',
        'until 15 January',
      ),
    });
    expect(p.deadlines).toMatchObject([
      {
        intake: 'summer',
        applicantGroup: 'all',
        closesMonth: 1,
        closesDay: 15,
      },
    ]);
    expect(p.deadlines[0].opensMonth).toBeUndefined();
  });

  it('keeps free text as a row without dates, one per start term', () => {
    const p = parse({
      Beginning: 'Winter and summer semester',
      'Application periods':
        'Please see our website for information about the application period.',
    });
    expect(p.deadlines.map((d) => d.intake)).toEqual(['winter', 'summer']);
    expect(p.deadlines.every((d) => d.closesMonth === undefined)).toBe(true);
    expect(p.deadlines[0].quote).toContain('Please see our website');
  });

  it('a single date with no semester is kept as text, not guessed into a window', () => {
    const p = parse({
      Beginning: 'Winter semester',
      'Application periods':
        'The following is valid for applicants from: all countries 15 July',
    });
    expect(p.deadlines).toHaveLength(1);
    expect(p.deadlines[0].closesMonth).toBeUndefined();
  });

  it('"no deadline listed" and no way to apply gives no row at all', () => {
    expect(
      parse({ 'Application periods': 'This programme has no deadline listed.' })
        .deadlines,
    ).toEqual([]);
  });

  it('uni-assist wins; e-mail only is direct; a plain website stays unknown', () => {
    const route = (value: string, links?: string) =>
      parse({
        ...apply(value, links),
        Beginning: 'Winter semester',
        'Application periods': period(
          'all countries',
          'winter',
          '1 March - 15 July',
        ),
      }).deadlines[0];
    expect(
      route(
        'Please apply via',
        '<a href="https://my.uni-assist.de/">uni-assist</a>.',
      ),
    ).toMatchObject({
      applicationRoute: 'uni_assist',
      applicationUrl: 'https://my.uni-assist.de/',
    });
    expect(
      route('Please apply via', '<a href="mailto:a@b.de">e-mail</a>.')
        .applicationRoute,
    ).toBe('direct');
    expect(
      route('Please check', '<a href="https://u.de/apply">this website</a>.'),
    ).toMatchObject({
      applicationRoute: 'unknown',
      applicationUrl: 'https://u.de/apply',
    });
  });

  it('keeps the link when a program lists no dates but says where to apply', () => {
    const p = parse({
      Beginning: 'Winter semester',
      ...apply(
        'Please check',
        '<a href="https://u.de/apply">this website</a>.',
      ),
      'Application periods': 'This programme has no deadline listed.',
    });
    expect(p.deadlines).toMatchObject([
      { intake: 'winter', applicationUrl: 'https://u.de/apply' },
    ]);
  });
});

describe('free text the engine must not read', () => {
  it('says the page mentions a GRE and a grade limit, with the sentence as the quote', () => {
    const p = parse({
      'Academic admission requirements':
        "A Bachelor's degree is needed. The final grade must be 2.5 or better. A GRE is recommended.",
    });
    const byType = Object.fromEntries(p.requirements.map((r) => [r.type, r]));
    expect(byType.academic_background).toMatchObject({
      status: 'yes',
      isCheckable: false,
    });
    expect(byType.gpa).toMatchObject({
      status: 'unknown',
      value: { mentionedOnPage: true },
    });
    expect(byType.gpa.quote).toBe('The final grade must be 2.5 or better.');
    expect(byType.gre).toMatchObject({
      status: 'unknown',
      value: { mentionedOnPage: true },
    });
  });

  it('keeps the whole admission text as plain text, for a reading (GM-28e)', () => {
    const p = parse({
      'Academic admission requirements':
        "A Bachelor's degree<br>in physics.   Grade 2.5.",
    });
    expect(p.admissionText).toBe("A Bachelor's degree in physics. Grade 2.5.");
    expect(parse({}).admissionText).toBeNull();
  });

  it('adds nothing when neither is mentioned', () => {
    const p = parse({
      'Academic admission requirements': "A Bachelor's degree is needed.",
    });
    expect(p.requirements.map((r) => r.type)).toEqual(['academic_background']);
  });
});

describe('quotes', () => {
  it('are never longer than the limit and are cut at a sentence end when possible', () => {
    const text = `${'This is a sentence. '.repeat(30)}`;
    const q = shorten(text);
    expect(q.length).toBeLessThanOrEqual(MAX_QUOTE);
    expect(q.endsWith('.')).toBe(true);
  });

  it('shortenAround keeps the needle that the start of the text would lose', () => {
    const text = `${'Filler words here. '.repeat(30)}The fee is 99 EUR today.`;
    expect(shorten(text)).not.toContain('99 EUR');
    expect(shortenAround(text, '99 EUR')).toContain('99 EUR');
  });

  it('every quote of a parsed page is found in the page text', () => {
    const long = 'Long text without end. '.repeat(40);
    const p = parse({
      'Teaching language': '<ul><li>English</li></ul>',
      'Tuition fees per semester': 'None',
      'Semester contribution': long + 'Fee 120 EUR per semester.',
      'Academic admission requirements': long + 'A GRE is needed.',
      'English language skills':
        'B2 required, please provide an official language certificate, e.g.: <ul><li>IELTS Academic: 6.5</li></ul>',
      'Application periods': period(
        'non-EU countries',
        'winter',
        '1 May - 31 May',
      ),
    });
    for (const fact of [...p.fees, ...p.requirements, ...p.deadlines]) {
      expect(fact.quote.length).toBeGreaterThan(0);
      expect(fact.quote.length).toBeLessThanOrEqual(MAX_QUOTE + 250);
    }
    // The parser checks every quote against the page text and reports the ones it cannot find.
    expect(p.problems).toEqual([]);
  });

  it('drops a fact whose quote is not on the page, and says so', () => {
    // No whitespace between the label and the value: "Tuition fees per semesterNone" is what the
    // page text says, so the quote "Tuition fees per semester None" is not on it.
    const html =
      '<html><body><h2 class="c-detail-header__title"><span>P</span></h2>' +
      '<h3 class="c-detail-header__subtitle">U</h3><dl>' +
      '<dt class="c-description-list__content">Tuition fees per semester</dt>' +
      '<dd class="c-description-list__content">None</dd></dl></body></html>';
    const p = parseDaadPage(html, 'x.html');
    expect(p.fees).toEqual([]);
    expect(p.problems.join()).toContain(
      'quote not found on the page: tuition none',
    );
  });
});
