import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';

// End-to-end: the real app, the real validation rules (configureApp) and the real local
// database. Run `npm run seed` first: these tests rely on the 5 seeded DAAD programs.

interface ListBody {
  data: Array<{
    id: string;
    name: string;
    startTerms: string[];
    teachingLanguages: string[];
    university: { name: string };
  }>;
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface DetailBody {
  id: string;
  fees: Array<{
    kind: string;
    applicantGroup: string;
    amount: string | null;
    source: { quote: string };
  }>;
  deadlines: Array<{
    intake: string;
    applicantGroup: string;
    closesMonth: number | null;
    closesDay: number | null;
    applicationRoute: string;
    source: { url: string; quote: string };
  }>;
}

describe('Programs (e2e)', () => {
  let app: INestApplication<App>;

  const get = (path: string) => request(app.getHttpServer()).get(path);

  const idOf = async (universityStart: string) => {
    const res = await get('/programs?limit=100').expect(200);
    const body = res.body as ListBody;
    const found = body.data.find((p) =>
      p.university.name.startsWith(universityStart),
    );
    if (!found) throw new Error(`seed program not found: ${universityStart}`);
    return found.id;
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

  describe('GET /programs', () => {
    it('lists the seeded programs with paging info', async () => {
      const res = await get('/programs').expect(200);
      const body = res.body as ListBody;

      expect(body.meta).toEqual({
        page: 1,
        limit: 20,
        total: 5,
        totalPages: 1,
      });
      expect(body.data).toHaveLength(5);
    });

    it('filters by intake: only programs that start in that term', async () => {
      const res = await get('/programs?intake=summer').expect(200);
      const body = res.body as ListBody;

      expect(body.meta.total).toBe(3);
      expect(body.data.every((p) => p.startTerms.includes('summer'))).toBe(
        true,
      );
    });

    it('filters by language, and an unused language gives an empty page', async () => {
      const english = (await get('/programs?language=english_only').expect(200))
        .body as ListBody;
      const german = (await get('/programs?language=german_only').expect(200))
        .body as ListBody;
      const both = (await get('/programs?language=both').expect(200))
        .body as ListBody;

      expect(english.meta.total).toBe(5);
      expect(german.meta.total).toBe(0);
      expect(german.data).toEqual([]);
      expect(both.meta.total).toBe(0);
    });

    it('several intakes mean any of them: winter + summer returns every program', async () => {
      const res = await get('/programs?intake=winter&intake=summer').expect(
        200,
      );

      expect((res.body as ListBody).meta.total).toBe(5);
    });

    it('filters by category and specialty', async () => {
      const cs = await get('/programs?category=Computer%20Science').expect(200);
      const eng = await get('/programs?category=Engineering').expect(200);
      const ai = await get(
        '/programs?specialty=Artificial%20Intelligence&specialty=Data%20Science',
      ).expect(200);

      expect((cs.body as ListBody).meta.total).toBe(5);
      expect((eng.body as ListBody).meta.total).toBe(0);
      expect((ai.body as ListBody).meta.total).toBe(5);
    });

    it('searches by program or university name', async () => {
      const found = (await get('/programs?q=bonn').expect(200))
        .body as ListBody;

      expect(found.data.length).toBeGreaterThan(0);
      expect(
        found.data.every((p) => /bonn/i.test(p.name + p.university.name)),
      ).toBe(true);
    });

    it('GET /programs/filters lists categories, specialties and types with counts', async () => {
      const res = await get('/programs/filters').expect(200);
      const body = res.body as {
        categories: Array<{
          value: string;
          count: number;
          specialties: Array<{ value: string; count: number }>;
        }>;
        types: Array<{ value: string; count: number }>;
      };

      expect(body.categories[0].value).toBe('Computer Science');
      expect(body.categories[0].count).toBe(5);
      expect(
        body.categories[0].specialties.some(
          (s) => s.value === 'Artificial Intelligence',
        ),
      ).toBe(true);
      expect(body.types.reduce((n, t) => n + t.count, 0)).toBe(5);
    });

    it('combines filters with AND', async () => {
      const res = await get(
        '/programs?intake=summer&language=english_only&category=Computer%20Science',
      ).expect(200);

      expect((res.body as ListBody).meta.total).toBe(3);
    });

    it('pages through results without repeating a program', async () => {
      const seen: string[] = [];
      for (const page of [1, 2, 3]) {
        const res = await get(`/programs?limit=2&page=${page}`).expect(200);
        const body = res.body as ListBody;
        expect(body.meta.totalPages).toBe(3);
        seen.push(...body.data.map((p) => p.id));
      }

      expect(seen).toHaveLength(5);
      expect(new Set(seen).size).toBe(5);
    });

    it.each([
      ['/programs?intake=autumn', 'intake must be one of'],
      [
        '/programs?language=English',
        'language must be one of: english_only, german_only, both',
      ],
      ['/programs?page=0', 'page must not be less than 1'],
      ['/programs?limit=500', 'limit must not be greater than 100'],
      ['/programs?foo=1', 'property foo should not exist'],
    ])('rejects %s with a clear 400', async (path, expected) => {
      const res = await get(path).expect(400);
      const body = res.body as { message: string[] };

      expect(body.message.join(' ')).toContain(expected);
    });
  });

  describe('GET /programs/:id', () => {
    it('returns the program with every fact tied to its source', async () => {
      const res = await get(`/programs/${await idOf('Brandenburg')}`).expect(
        200,
      );
      const body = res.body as DetailBody;

      expect(body.deadlines).toHaveLength(4);
      expect(body.deadlines.every((d) => d.source.url && d.source.quote)).toBe(
        true,
      );
      const nonEuWinter = body.deadlines.find(
        (d) => d.applicantGroup === 'non_eu' && d.intake === 'winter',
      );
      expect(nonEuWinter).toMatchObject({
        closesMonth: 7,
        closesDay: 15,
        applicationRoute: 'uni_assist',
      });
    });

    it('says whether the full requirement list was read (not yet, for the seeded programs)', async () => {
      const res = await get(`/programs/${await idOf('Brandenburg')}`).expect(
        200,
      );
      // Same trust rule as everywhere: no date means nobody has read the full list.
      expect(res.body).toMatchObject({
        requirementsCheckedAt: null,
        requirementsSources: [],
        stepsCheckedAt: null,
        stepsSources: [],
        openQuestions: [],
      });
    });

    it('OTH: read in full for matching, not for steps, with an open question', async () => {
      const res = await get(`/programs/${await idOf('Ostbayerische')}`).expect(
        200,
      );
      const body = res.body as {
        requirementsCheckedAt: string | null;
        requirementsSources: string[];
        stepsCheckedAt: string | null;
        openQuestions: string[];
      };
      expect(body.requirementsCheckedAt).not.toBeNull();
      expect(body.requirementsSources.length).toBeGreaterThan(0);
      expect(body.stepsCheckedAt).toBeNull();
      expect(body.openQuestions.join(' ')).toContain('essay');
    });

    it('does not leak internal source fields', async () => {
      const res = await get(`/programs/${await idOf('Brandenburg')}`).expect(
        200,
      );

      expect(JSON.stringify(res.body)).not.toContain('contentHash');
    });

    it('keeps the non-EU tuition row (500 EUR) for the applied-sciences program', async () => {
      const res = await get(`/programs/${await idOf('Ostbayerische')}`).expect(
        200,
      );
      const tuition = (res.body as DetailBody).fees.filter(
        (f) => f.kind === 'tuition',
      );

      expect(tuition).toHaveLength(1);
      expect(tuition[0]).toMatchObject({
        applicantGroup: 'non_eu',
        amount: '500',
      });
    });

    it('returns 400 for an id that is not a UUID', async () => {
      await get('/programs/not-a-uuid').expect(400);
    });

    it('returns 404 for a valid UUID that does not exist', async () => {
      await get('/programs/11111111-1111-4111-8111-111111111111').expect(404);
    });
  });
  // GM-28d: a program DAAD no longer lists is hidden from the list, the filter counts and
  // matching, but its page still opens (a saved shortlist may point at it) and says so.
  describe('a program DAAD no longer lists', () => {
    let prisma: PrismaService;
    let hiddenId: string;

    beforeAll(async () => {
      prisma = app.get(PrismaService);
      hiddenId = await idOf('Ostbayerische');
      await prisma.program.update({
        where: { id: hiddenId },
        data: { delistedAt: new Date('2026-12-07T00:00:00Z') },
      });
    });

    afterAll(async () => {
      await prisma.program.update({
        where: { id: hiddenId },
        data: { delistedAt: null },
      });
    });

    it('is not in the list, the filter counts or matching', async () => {
      const list = (await get('/programs?limit=100').expect(200))
        .body as ListBody;
      expect(list.meta.total).toBe(4);
      expect(list.data.map((p) => p.id)).not.toContain(hiddenId);

      const filters = (await get('/programs/filters').expect(200)).body as {
        categories: Array<{ count: number }>;
      };
      expect(filters.categories.reduce((n, c) => n + c.count, 0)).toBe(4);

      const matching = (
        await request(app.getHttpServer())
          .post('/matching')
          .send({
            degree: 'Bachelor of Science (BSc)',
            fieldCategory: 'Computer Science',
            field: 'Artificial Intelligence',
            university: 'cairo_university',
            graduationStatus: 'graduated',
            gradingSystem: 'german',
            gpa: 2.5,
          })
          .expect(200)
      ).body as { totals: Record<string, number> };
      expect(Object.values(matching.totals).reduce((n, v) => n + v, 0)).toBe(4);
    });

    it('still opens, with the date DAAD stopped listing it', async () => {
      const res = await get(`/programs/${hiddenId}`).expect(200);
      expect((res.body as { delistedAt: string }).delistedAt).toBe(
        '2026-12-07T00:00:00.000Z',
      );
    });
  });
});
