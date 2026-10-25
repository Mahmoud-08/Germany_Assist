import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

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

    it('filters by field, ignoring case', async () => {
      const res = await get('/programs?field=computer%20science').expect(200);

      expect((res.body as ListBody).meta.total).toBe(5);
    });

    it('combines filters with AND', async () => {
      const res = await get(
        '/programs?intake=summer&language=english_only&field=Computer%20Science',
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
});
