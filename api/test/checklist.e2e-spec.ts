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
    expect(body.steps.some((s) => s.status === 'conditional')).toBe(false);
  });
});
