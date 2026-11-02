import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

// End-to-end: real app, real validation, real local database. Run `npm run seed` first.

const BASE = {
  degree: 'Bachelor of Science (BSc)',
  fieldCategory: 'Computer Science',
  field: 'Artificial Intelligence',
  university: 'cairo_university',
  graduationStatus: 'graduated',
  gradingSystem: 'german',
  gpa: 2.5,
};

interface Item {
  program: { id: string; name: string; university: { name: string } };
  requirementsCheck: { checkedAt: string; sources: string[] } | null;
  stepsCheck: { checkedAt: string; sources: string[] } | null;
  openQuestions: string[];
  openItems: { on_you: number; ask_university: number; read_it: number };
  reasons: Array<{
    rule: string;
    outcome: string;
    code: string;
    source?: { url: string };
  }>;
}
interface MatchBody {
  groups: {
    eligible: Item[];
    partially_eligible: Item[];
    not_eligible: Item[];
  };
  totals: {
    eligible: number;
    partially_eligible: number;
    not_eligible: number;
  };
  onlyOnYou: number;
  page: number;
  limit: number;
  hiddenByPreferences: number;
}

describe('Matching (e2e)', () => {
  let app: INestApplication<App>;

  const post = (body: unknown) =>
    request(app.getHttpServer())
      .post('/matching')
      .send(body as object);

  const match = async (profile: object) =>
    (await post(profile).expect(200)).body as MatchBody;

  const all = (body: MatchBody) => [
    ...body.groups.eligible,
    ...body.groups.partially_eligible,
    ...body.groups.not_eligible,
  ];
  const inGroup = (body: MatchBody, university: string) => {
    for (const [group, items] of Object.entries(body.groups)) {
      if (items.some((i) => i.program.university.name === university))
        return group;
    }
    return undefined;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects an empty profile, naming the missing answers', async () => {
    const res = await post({}).expect(400);
    const { fields } = res.body as { fields: Record<string, string[]> };
    expect(fields).toHaveProperty('degree');
    expect(fields).toHaveProperty('gpa');
  });

  it('rejects an invalid profile and unknown fields', async () => {
    await post({ ...BASE, gpa: 9 }).expect(400);
    await post({ ...BASE, extra: 1 }).expect(400);
  });

  it('puts every seeded program in a group, with reasons and sources', async () => {
    const body = await match(BASE);
    const items = all(body);
    expect(items.length).toBeGreaterThan(0);
    expect(body.hiddenByPreferences).toBe(0);
    for (const item of items) {
      expect(item.reasons.length).toBeGreaterThan(0);
    }
    // Only OTH was read in full for matching, so only OTH assumes "not listed means not
    // required". Nobody has the steps check yet, so no program is "fully checked".
    for (const item of items) {
      const isOth = item.program.university.name.includes('Amberg');
      expect(item.stepsCheck).toBeNull();
      expect(item.requirementsCheck === null).toBe(!isOth);
      expect(item.reasons.map((r) => r.code).includes('not_listed')).toBe(
        isOth,
      );
    }
    // At least one reason is backed by a source quote (the trust rule).
    expect(items.some((i) => i.reasons.some((r) => r.source?.url))).toBe(true);
  });

  it('OTH: GRE is met (not listed anywhere), the essay question is open, still partial', async () => {
    const body = await match(BASE);
    const oth = all(body).find((i) =>
      i.program.university.name.includes('Amberg'),
    )!;
    expect(oth.reasons.find((r) => r.rule === 'gre')).toMatchObject({
      outcome: 'met',
      code: 'not_listed',
    });
    expect(oth.requirementsCheck?.sources.length).toBeGreaterThan(0);
    expect(oth.openQuestions.join(' ')).toContain('essay');
    expect(inGroup(body, oth.program.university.name)).toBe(
      'partially_eligible',
    );
  });

  it('OTH degree: an AI student is eligible with the credits as a note; a civil engineer is "the board decides"', async () => {
    const reasonsOf = async (profile: object) => {
      const body = await match(profile);
      return all(body).find((i) =>
        i.program.university.name.includes('Amberg'),
      )!.reasons;
    };
    const ai = await reasonsOf({
      ...BASE,
      english: { test: 'ielts', score: 7 },
    });
    expect(ai.find((r) => r.rule === 'degree_field')).toMatchObject({
      outcome: 'met',
      code: 'field_accepted',
    });
    expect(ai.find((r) => r.rule === 'degree_credits')).toMatchObject({
      outcome: 'check_yourself',
      code: 'credits_not_checked',
    });
    // Nothing is unknown: every other OTH rule is met for this student, so OTH is eligible.
    expect(ai.filter((r) => r.outcome === 'unknown')).toEqual([]);
    const body = await match({ ...BASE, english: { test: 'ielts', score: 7 } });
    expect(body.groups.eligible.map((i) => i.program.university.name)).toEqual([
      expect.stringContaining('Amberg'),
    ]);

    const civil = await reasonsOf({
      english: { test: 'ielts', score: 7 },
      ...BASE,
      fieldCategory: 'Engineering',
      field: 'Civil Engineering',
    });
    expect(civil.find((r) => r.rule === 'degree_field')).toMatchObject({
      outcome: 'unknown',
      code: 'field_board_decides',
    });
  });

  it('changing the profile changes the results', async () => {
    const name = 'Heinrich Heine University Düsseldorf';
    // HHU asks for German grade 2.5 or better.
    const fits = await match({ ...BASE, gpa: 2.5 });
    const tooLow = await match({ ...BASE, gpa: 3.0 });

    expect(inGroup(fits, name)).toBe('partially_eligible');
    expect(inGroup(tooLow, name)).toBe('not_eligible');
  });

  it('says what is open on every program, fewest things for the university first', async () => {
    const body = await match(BASE);
    const middle = body.groups.partially_eligible;
    const asks = (i: Item) => i.openItems.ask_university + i.openItems.read_it;

    // Every open item matches an `unknown` reason, so nothing is counted that the card hides.
    for (const item of middle) {
      const unknown = item.reasons.filter(
        (r) => r.outcome === 'unknown',
      ).length;
      const open = item.openItems;
      expect(
        open.on_you + open.ask_university + open.read_it,
      ).toBeLessThanOrEqual(unknown);
    }
    // Sorted by the number of things only the university can settle.
    for (let i = 1; i < middle.length; i++) {
      expect(asks(middle[i - 1])).toBeLessThanOrEqual(asks(middle[i]));
    }
    expect(body.onlyOnYou).toBeLessThanOrEqual(body.totals.partially_eligible);
  });

  describe('paging', () => {
    const postPaged = (query: string) =>
      request(app.getHttpServer()).post(`/matching?${query}`).send(BASE);

    it('totals cover every program, and pages cut the lists', async () => {
      const full = await match(BASE);
      const total = Object.values(full.totals).reduce((a, b) => a + b, 0);
      expect(total).toBe(all(full).length);

      const paged = (await postPaged('limit=2').expect(200)).body as MatchBody;
      expect(paged.totals).toEqual(full.totals);
      for (const items of Object.values(paged.groups)) {
        expect(items.length).toBeLessThanOrEqual(2);
      }
    });

    it('a status and page give that group only, with no repeats across pages', async () => {
      const first = (
        await postPaged('status=partially_eligible&limit=2&page=1').expect(200)
      ).body as MatchBody;
      const second = (
        await postPaged('status=partially_eligible&limit=2&page=2').expect(200)
      ).body as MatchBody;
      expect(first.groups.eligible).toEqual([]);
      expect(first.groups.not_eligible).toEqual([]);
      const ids = [
        ...first.groups.partially_eligible,
        ...second.groups.partially_eligible,
      ].map((i) => i.program.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('rejects a bad status, page or limit, and a page with no status', async () => {
      await postPaged('status=maybe').expect(400);
      await postPaged('status=eligible&page=0').expect(400);
      await postPaged('limit=51').expect(400);
      await postPaged('limit=abc').expect(400);
      await postPaged('page=2').expect(400);
      await postPaged('colour=red').expect(400);
    });
  });

  it('a preference that fits no program hides them and says how many', async () => {
    const all5 = await match(BASE);
    const total = all(all5).length;
    // Every seeded program is taught in English, so "German only" hides them all.
    const body = await match({
      ...BASE,
      preferences: { languageOfInstruction: 'german_only' },
    });
    expect(all(body)).toHaveLength(0);
    expect(body.hiddenByPreferences).toBe(total);
  });
});
