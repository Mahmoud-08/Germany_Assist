import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

// End-to-end: the real app and the real validation pipe. No database is read.

const BASE = {
  degree: 'Bachelor of Science (BSc)',
  fieldCategory: 'Computer Science',
  field: 'Computer Science (core)',
  university: 'cairo_university',
  graduationStatus: 'graduated',
  gradingSystem: 'gpa_4',
  gpa: 3,
  minPassGrade: 1,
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
      minPassGrade: 1,
      gpa: 3.2,
      english: { test: 'ielts', score: 6.5 },
      targetIntake: 'winter',
    };
    const res = await post(profile).expect(200);
    expect(res.body).toEqual(profile);
  });

  it('lists the degrees and the two-level field tree the form may offer', async () => {
    const res = await request(app.getHttpServer())
      .get('/profile/options')
      .expect(200);
    const body = res.body as {
      degrees: string[];
      fieldCategories: string[];
      fieldTree: { category: string; fields: string[] }[];
    };
    expect(body.degrees).toContain('Bachelor of Science (BSc)');
    expect(body.fieldCategories).toEqual([
      'Computer Science',
      'Engineering',
      'Other',
    ]);
    const branch = (category: string) =>
      body.fieldTree.find((b) => b.category === category)!.fields;
    expect(branch('Computer Science')).toContain('Artificial Intelligence');
    expect(branch('Engineering')).toContain('Mechanical Engineering');
    expect(branch('Engineering')).not.toContain('Artificial Intelligence');
  });

  it('takes the category without a specialty, and refuses a specialty from the other category', async () => {
    await post({ ...BASE, field: undefined }).expect(200);
    const res = await post({ ...BASE, field: 'Civil Engineering' }).expect(400);
    expect((res.body as { message: string[] }).message.join()).toContain(
      'is not a Computer Science specialty',
    );
  });

  it('lists the universities by name and never sends the anabin rating', async () => {
    const res = await request(app.getHttpServer())
      .get('/profile/options')
      .expect(200);
    const body = res.body as {
      universities: Array<{ key: string; name: string }>;
      otherUniversity: string;
    };
    expect(body.universities.map((u) => u.key)).toContain('cairo_university');
    expect(body.otherUniversity).toBe('other');
    expect(JSON.stringify(res.body)).not.toMatch(/h_plus|h_minus|status/);
  });

  it('answers 400 for a free-text university', async () => {
    const res = await post({ ...BASE, university: 'Cairo University' }).expect(
      400,
    );
    expect((res.body as { message: string[] }).message).toContain(
      'university must be one of the listed universities or other',
    );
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
      minPassGrade: 1,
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

  describe('POST /profile/german-grade', () => {
    const convert = (body: unknown) =>
      request(app.getHttpServer())
        .post('/profile/german-grade')
        .send(body as object);

    it('converts a GPA with the pass mark the student gives', async () => {
      const res = await convert({
        gradingSystem: 'gpa_4',
        gpa: 3,
        minPassGrade: 2,
      }).expect(200);
      expect(res.body).toMatchObject({
        germanGrade: 2.5,
        nmin: 2,
        minPassSource: 'student',
      });
    });

    it('passes a German grade through without a pass mark', async () => {
      const res = await convert({ gradingSystem: 'german', gpa: 1.7 }).expect(
        200,
      );
      expect(res.body).toMatchObject({
        germanGrade: 1.7,
        minPassSource: 'not_needed',
      });
    });

    it('answers 200 with a reason for a grade below the pass mark', async () => {
      const res = await convert({
        gradingSystem: 'gpa_4',
        gpa: 1.5,
        minPassGrade: 2,
      }).expect(200);
      expect(res.body).toMatchObject({ germanGrade: null });
      expect((res.body as { reason: string }).reason).toContain('pass mark');
    });

    it('answers 400 for a missing or out-of-range answer', async () => {
      await convert({}).expect(400);
      await convert({ gradingSystem: 'gpa_4', gpa: 7, minPassGrade: 1 }).expect(
        400,
      );
      await convert({ gradingSystem: 'gpa_4', gpa: 3 }).expect(400); // pass mark required
      await convert({ gradingSystem: 'percentage', gpa: 80 }).expect(400); // no such system
      await convert({
        gradingSystem: 'german',
        gpa: 2,
        minPassGrade: 4,
      }).expect(400);
      await convert({
        gradingSystem: 'gpa_4',
        gpa: 3,
        minPassGrade: 4,
      }).expect(400);
    });
  });
});
