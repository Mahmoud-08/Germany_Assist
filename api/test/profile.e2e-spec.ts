import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

// End-to-end: the real app and the real validation pipe. No database is read.

const BASE = {
  degree: 'Bachelor of Science (BSc)',
  field: 'Computer Science (core)',
  university: 'Cairo University',
  graduationStatus: 'graduated',
  gradingSystem: 'percentage',
  gpa: 80,
};

describe('Profile (e2e)', () => {
  let app: INestApplication<App>;

  const post = (body: unknown) =>
    request(app.getHttpServer())
      .post('/profile/validate')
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

  it('returns a valid profile unchanged', async () => {
    const profile = {
      ...BASE,
      gradingSystem: 'gpa_4',
      gpa: 3.2,
      english: { test: 'ielts', score: 6.5 },
      targetIntake: 'winter',
    };
    const res = await post(profile).expect(200);
    expect(res.body).toEqual(profile);
  });

  it('lists the degrees and fields the form may offer', async () => {
    const res = await request(app.getHttpServer())
      .get('/profile/options')
      .expect(200);
    const body = res.body as { degrees: string[]; fields: string[] };
    expect(body.degrees).toContain('Bachelor of Science (BSc)');
    expect(body.fields).toContain('Mechanical Engineering');
    expect(body.fields).toContain('Other');
  });

  it('accepts the required answers alone', async () => {
    await post(BASE).expect(200);
  });

  it('answers 400 when a required answer is missing', async () => {
    const res = await post({}).expect(400);
    expect((res.body as { message: string[] }).message).toContain(
      'university is required',
    );
  });

  it('answers 400 with readable messages for a bad profile', async () => {
    const res = await post({
      ...BASE,
      gradingSystem: 'gpa_4',
      gpa: 7,
      english: { test: 'ielts', score: 11 },
    }).expect(400);
    const messages = (res.body as { message: string[] }).message;
    expect(messages).toContain('gpa must be between 0 and 4 for gpa_4');
    expect(messages.join()).toContain('ielts score must be between 0 and 9');
    // The same messages, grouped by the field they belong to.
    const fields = (res.body as { fields: Record<string, string[]> }).fields;
    expect(Object.keys(fields).sort()).toEqual(['english.score', 'gpa']);
  });

  it('rejects an unknown field', async () => {
    await post({ ...BASE, nickname: 'Sam' }).expect(400);
  });
});
