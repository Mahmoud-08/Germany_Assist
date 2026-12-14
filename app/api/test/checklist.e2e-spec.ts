import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

// End-to-end: real app, real validation, real local database. Run `npm run seed` first.

interface ChecklistBody {
  programs: Array<{ id: string; route: string }>;
  steps: Array<{ status: string; step: { key: string } }>;
  documents: unknown[];
  notes: unknown[];
}

describe('Checklist (e2e)', () => {
  let app: INestApplication<App>;

  const post = (body: unknown) =>
    request(app.getHttpServer())
      .post('/checklist')
      .send(body as object);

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

  it('rejects a body without programIds', async () => {
    await post({}).expect(400);
  });

  it('rejects ids that are not UUIDs', async () => {
    await post({ programIds: ['abc'] }).expect(400);
  });

  it('rejects duplicate ids', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    await post({ programIds: [id, id] }).expect(400);
  });

  it('rejects an invalid universityKind and unknown fields', async () => {
    await post({ profile: { universityKind: 'x' }, programIds: [] }).expect(
      400,
    );
    await post({ programIds: [], extra: 1 }).expect(400);
  });

  it('answers 404 for a program that does not exist', async () => {
    await post({
      programIds: ['11111111-1111-4111-8111-111111111111'],
    }).expect(404);
  });

  it('builds a checklist for a seeded program', async () => {
    const list = await request(app.getHttpServer())
      .get('/programs?limit=1')
      .expect(200);
    const id = (list.body as { data: Array<{ id: string }> }).data[0].id;

    const res = await post({ programIds: [id] }).expect(200);
    const body = res.body as ChecklistBody;
    expect(body.programs).toHaveLength(1);
    expect(body.steps.length).toBeGreaterThan(0);
    // universityKind was not sent, so the two stamp steps are marked conditional
    expect(body.steps.some((s) => s.status === 'conditional')).toBe(true);
  });

  it('drops the conditional marks once universityKind is known', async () => {
    const res = await post({
      profile: { universityKind: 'public' },
      programIds: [],
    }).expect(200);
    const body = res.body as ChecklistBody;
    // the ZAB step still depends on the university's anabin rating, which was not sent
    const marked = body.steps.filter((s) => s.status === 'conditional');
    expect(marked.map((s) => s.step.key)).toEqual(['a3_zab_statement']);
  });

  it('makes the ZAB step required for an H- university, by key only', async () => {
    const res = await post({
      profile: { university: 'akadimiyya_helwan' },
      programIds: [],
    }).expect(200);
    const body = res.body as ChecklistBody;
    const zab = body.steps.find((s) => s.step.key === 'a3_zab_statement');
    expect(zab?.status).toBe('required');
    // the student's own rating is never returned (the step's rule text may name h_minus)
    expect(JSON.stringify(body)).not.toMatch(/anabinStatus|akadimiyya/i);
  });

  it('sends places, links, number sources and where to get documents (GM-65)', async () => {
    const res = await post({ programIds: [] }).expect(200);
    const body = res.body as {
      steps: Array<{
        step: {
          key: string;
          places: Array<{ name_ar?: string; map_url?: string }>;
          links: unknown[];
          cost?: { source?: { url: string } };
          estimated_days_source?: { url: string };
        };
      }>;
      documents: Array<{
        document: { key: string; where_to_get?: { office: string } };
      }>;
    };
    const ministry = body.steps.find(
      (s) => s.step.key === 's4_foreign_ministry',
    )!.step;
    expect(ministry.places.length).toBeGreaterThan(1);
    expect(ministry.places[0].name_ar).toBeDefined();
    expect(ministry.places[0].map_url).toBeDefined();
    expect(ministry.links).toHaveLength(1);
    expect(ministry.cost?.source?.url).toContain('mfa.gov.eg');
    expect(ministry.estimated_days_source?.url).toBe('first-hand');
    const transcript = body.documents.find(
      (d) => d.document.key === 'transcript',
    );
    expect(transcript?.document.where_to_get?.office).toBeDefined();
  });

  it('rejects a university key that is not in the list', async () => {
    await post({ profile: { university: 'nope' }, programIds: [] }).expect(400);
  });
});
