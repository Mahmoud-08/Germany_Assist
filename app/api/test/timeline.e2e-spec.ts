import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

// End-to-end: real app, real validation, real local database (the e2e test database, see
// test/test-db.ts). The clock is the real one, so these tests check the shape and the rules,
// not exact dates (the engine's unit tests pin the day).

interface TimelineBody {
  targetIntake: string;
  today: string;
  tightDays: number;
  steps: Array<{
    stepKey: string;
    state: string;
    startBy: string | null;
    boundBy: string | null;
  }>;
  programs: Array<{
    programId: string;
    verdict: string;
    deadline: string | null;
    conflicts: Array<{ code: string }>;
  }>;
  afterAdmission: string[];
}

describe('Timeline (e2e)', () => {
  let app: INestApplication<App>;
  let ids: string[];

  const post = (body: unknown) =>
    request(app.getHttpServer())
      .post('/timeline')
      .send(body as object);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const list = await request(app.getHttpServer())
      .get('/programs?limit=20')
      .expect(200);
    ids = (list.body as { data: Array<{ id: string }> }).data.map((p) => p.id);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects a body without a targetIntake or with a wrong one', async () => {
    await post({ programIds: [] }).expect(400);
    await post({ programIds: [], targetIntake: 'spring' }).expect(400);
  });

  it('rejects a step key that is not in the content, duplicates and unknown fields', async () => {
    await post({
      programIds: [],
      targetIntake: 'winter',
      doneStepKeys: ['nope'],
    }).expect(400);
    await post({
      programIds: [],
      targetIntake: 'winter',
      doneStepKeys: ['s1_university_stamp', 's1_university_stamp'],
    }).expect(400);
    await post({ programIds: [], targetIntake: 'winter', extra: 1 }).expect(
      400,
    );
  });

  it('rejects ids that are not UUIDs and more than 20 programs', async () => {
    await post({ programIds: ['abc'], targetIntake: 'winter' }).expect(400);
    const many = Array.from(
      { length: 21 },
      (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
    );
    await post({ programIds: many, targetIntake: 'winter' }).expect(400);
  });

  it('answers 404 for a program that does not exist', async () => {
    await post({
      programIds: ['11111111-1111-4111-8111-111111111111'],
      targetIntake: 'winter',
    }).expect(404);
  });

  it('answers with no programs: dated steps need a deadline, so none have dates', async () => {
    const res = await post({
      profile: { universityKind: 'public' },
      programIds: [],
      targetIntake: 'winter',
    }).expect(200);
    const body = res.body as TimelineBody;
    expect(body.programs).toEqual([]);
    expect(body.steps.length).toBeGreaterThan(0);
    expect(body.steps.every((s) => s.startBy === null)).toBe(true);
    expect(body.afterAdmission).toContain('v1_visa_appointment');
    expect(body.tightDays).toBe(14);
  });

  it('gives each seeded program a verdict, and "no_deadline" where the program publishes no dates', async () => {
    const res = await post({
      profile: { universityKind: 'public' },
      programIds: ids,
      targetIntake: 'winter',
    }).expect(200);
    const body = res.body as TimelineBody;

    expect(body.targetIntake).toBe('winter');
    expect(body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.programs.map((p) => p.programId)).toEqual(ids);
    for (const p of body.programs) {
      expect(['on_track', 'tight', 'impossible', 'no_deadline']).toContain(
        p.verdict,
      );
      // a verdict with a date, or no verdict without one: never a guess
      expect(p.deadline === null).toBe(p.verdict === 'no_deadline');
      if (p.verdict === 'no_deadline') {
        expect(p.conflicts.map((c) => c.code)).toContain('no_deadline_dates');
      }
    }
    // Bonn and Düsseldorf only link to a page; the others publish dates.
    expect(body.programs.some((p) => p.verdict === 'no_deadline')).toBe(true);
    expect(body.programs.some((p) => p.verdict !== 'no_deadline')).toBe(true);

    // the dated steps are the application steps; the visa chain has no dates
    const dated = body.steps.filter((s) => s.startBy !== null);
    expect(dated.length).toBeGreaterThan(0);
    expect(dated.every((s) => ids.includes(s.boundBy!))).toBe(true);
    expect(body.steps.map((s) => s.stepKey)).not.toContain(
      'v1_visa_appointment',
    );
    expect(body.afterAdmission).toContain('v1_visa_appointment');
  });

  it('takes a step the student has done out of the plan', async () => {
    const res = await post({
      profile: { universityKind: 'public' },
      programIds: ids,
      targetIntake: 'winter',
      doneStepKeys: ['s1_university_stamp'],
    }).expect(200);
    const stamp = (res.body as TimelineBody).steps.find(
      (s) => s.stepKey === 's1_university_stamp',
    )!;
    expect(stamp.state).toBe('done');
    expect(stamp.startBy).toBeNull();
  });
});
