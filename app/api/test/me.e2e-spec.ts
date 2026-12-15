import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { PrismaService } from './../src/prisma/prisma.service';

// End-to-end (GM-42): the signed-in user's own profile and checklist, on the test database.
// The main thing it proves is the bug the owner hit: a second account must never see the first
// account's data. Every username starts with this run's prefix and afterAll deletes those users
// (their profile and shortlist go with them).
const RUN = `me_${Date.now().toString(36)}`;
const PASSWORD = 'long enough password';

const PROFILE = {
  degree: 'Bachelor of Science (BSc)',
  fieldCategory: 'Computer Science',
  field: 'Computer Science (core)',
  university: 'cairo_university',
  graduationStatus: 'graduated',
  graduationDate: '2024-07-15',
  gradingSystem: 'gpa_4',
  gpa: 3.25,
  minPassGrade: 1,
  english: { test: 'ielts', score: 6.5, cefr: 'B2' },
  taughtInEnglish: 'yes',
  german: { test: 'goethe', cefr: 'A2' },
  greStatus: 'no',
  targetIntake: 'winter',
  preferences: { languageOfInstruction: 'english_only' },
};

describe('Account data /me (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let programs: string[];

  const http = () => request(app.getHttpServer());

  // A fresh account and its access token.
  async function newUser(label: string) {
    const res = await http()
      .post('/auth/register')
      .send({ username: `${RUN}_${label}`, password: PASSWORD })
      .expect(201);
    const body = res.body as { accessToken: string; user: { id: string } };
    return { token: body.accessToken, id: body.user.id };
  }
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    programs = (
      await prisma.program.findMany({ select: { id: true }, take: 3 })
    ).map((p) => p.id);
    expect(programs.length).toBe(3);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: { startsWith: RUN } } });
    await app.close();
  });

  describe('needs a login', () => {
    const PID = '11111111-1111-4111-8111-111111111111';
    it.each([
      ['get', '/me/profile'],
      ['put', '/me/profile'],
      ['delete', '/me/profile'],
      ['get', '/me/shortlist'],
      ['put', `/me/shortlist/${PID}`],
      ['delete', `/me/shortlist/${PID}`],
      ['delete', '/me/shortlist'],
      ['get', '/me/progress'],
      ['put', '/me/progress/a1_anabin_university'],
      ['delete', '/me/progress/a1_anabin_university'],
      ['delete', '/me/progress'],
    ] as const)('%s %s without a token is 401', async (method, path) => {
      await http()[method](path).expect(401);
    });

    it('refuses a token that is not an access token', async () => {
      await http().get('/me/profile').set(as('not.a.token')).expect(401);
    });
  });

  describe('profile', () => {
    it('is empty for a new account, and reading creates nothing', async () => {
      const u = await newUser('empty');
      const res = await http().get('/me/profile').set(as(u.token)).expect(200);
      expect(res.body).toEqual({});
      expect(await prisma.userProfile.count({ where: { userId: u.id } })).toBe(
        0,
      );
    });

    it('saves a profile and gives back exactly what was saved', async () => {
      const u = await newUser('save');
      const put = await http()
        .put('/me/profile')
        .set(as(u.token))
        .send(PROFILE)
        .expect(200);
      expect(put.body).toEqual(PROFILE);
      const get = await http().get('/me/profile').set(as(u.token)).expect(200);
      expect(get.body).toEqual(PROFILE);
    });

    it('a second save replaces the first: an answer left out is cleared', async () => {
      const u = await newUser('replace');
      await http()
        .put('/me/profile')
        .set(as(u.token))
        .send(PROFILE)
        .expect(200);
      const { english, german, ...rest } = PROFILE;
      void english;
      void german;
      const res = await http()
        .put('/me/profile')
        .set(as(u.token))
        .send(rest)
        .expect(200);
      expect(res.body).toEqual(rest);
      expect(res.body).not.toHaveProperty('english');
    });

    it('refuses an invalid profile (400 with fields) and keeps the saved one', async () => {
      const u = await newUser('invalid');
      await http()
        .put('/me/profile')
        .set(as(u.token))
        .send(PROFILE)
        .expect(200);
      const bad = await http()
        .put('/me/profile')
        .set(as(u.token))
        .send({ ...PROFILE, gpa: 9 })
        .expect(400);
      expect(Object.keys((bad.body as { fields: object }).fields)).toContain(
        'gpa',
      );
      const get = await http().get('/me/profile').set(as(u.token)).expect(200);
      expect(get.body).toEqual(PROFILE);
    });

    it('clears the answers on DELETE but keeps the checklist', async () => {
      const u = await newUser('clear');
      await http()
        .put('/me/profile')
        .set(as(u.token))
        .send(PROFILE)
        .expect(200);
      await http()
        .put(`/me/shortlist/${programs[0]}`)
        .set(as(u.token))
        .expect(200);
      await http().delete('/me/profile').set(as(u.token)).expect(204);
      const profile = await http().get('/me/profile').set(as(u.token));
      expect(profile.body).toEqual({});
      const list = await http().get('/me/shortlist').set(as(u.token));
      expect(list.body).toEqual({ programIds: [programs[0]] });
    });
  });

  describe('checklist (shortlist)', () => {
    it('is empty for a new account', async () => {
      const u = await newUser('sl_empty');
      const res = await http()
        .get('/me/shortlist')
        .set(as(u.token))
        .expect(200);
      expect(res.body).toEqual({ programIds: [] });
    });

    it('adds in order, adding twice changes nothing, and removes and clears', async () => {
      const u = await newUser('sl_ops');
      const put = (id: string) =>
        http().put(`/me/shortlist/${id}`).set(as(u.token)).expect(200);
      await put(programs[1]);
      await put(programs[0]);
      const again = await put(programs[1]);
      expect(again.body).toEqual({ programIds: [programs[1], programs[0]] });

      const removed = await http()
        .delete(`/me/shortlist/${programs[1]}`)
        .set(as(u.token))
        .expect(200);
      expect(removed.body).toEqual({ programIds: [programs[0]] });
      // Removing something that is not there is fine.
      await http()
        .delete(`/me/shortlist/${programs[2]}`)
        .set(as(u.token))
        .expect(200);

      await put(programs[2]);
      const cleared = await http()
        .delete('/me/shortlist')
        .set(as(u.token))
        .expect(200);
      expect(cleared.body).toEqual({ programIds: [] });
    });

    it('404 for a program that does not exist, 400 for a bad id', async () => {
      const u = await newUser('sl_bad');
      await http()
        .put('/me/shortlist/11111111-1111-4111-8111-111111111111')
        .set(as(u.token))
        .expect(404);
      await http().put('/me/shortlist/not-a-uuid').set(as(u.token)).expect(400);
    });
  });

  // GM-43: ticked checklist steps, by step key.
  describe('progress', () => {
    const A1 = 'a1_anabin_university';
    const A2 = 'a2_anabin_degree';

    it('is empty for a new account, and reading creates nothing', async () => {
      const u = await newUser('pempty');
      const res = await http().get('/me/progress').set(as(u.token)).expect(200);
      expect(res.body).toEqual({ stepKeys: [] });
      expect(await prisma.userProfile.count({ where: { userId: u.id } })).toBe(
        0,
      );
    });

    it('ticks steps in order, ticking twice changes nothing, and a new request still sees them', async () => {
      const u = await newUser('ptick');
      await http().put(`/me/progress/${A1}`).set(as(u.token)).expect(200);
      await http().put(`/me/progress/${A2}`).set(as(u.token)).expect(200);
      const again = await http()
        .put(`/me/progress/${A1}`)
        .set(as(u.token))
        .expect(200);
      expect(again.body).toEqual({ stepKeys: [A1, A2] });
      const res = await http().get('/me/progress').set(as(u.token)).expect(200);
      expect(res.body).toEqual({ stepKeys: [A1, A2] });
    });

    it('un-ticks one step (also one that was never ticked) and resets all', async () => {
      const u = await newUser('puntick');
      await http().put(`/me/progress/${A1}`).set(as(u.token)).expect(200);
      await http().put(`/me/progress/${A2}`).set(as(u.token)).expect(200);
      const one = await http()
        .delete(`/me/progress/${A1}`)
        .set(as(u.token))
        .expect(200);
      expect(one.body).toEqual({ stepKeys: [A2] });
      await http().delete(`/me/progress/${A1}`).set(as(u.token)).expect(200);
      const all = await http()
        .delete('/me/progress')
        .set(as(u.token))
        .expect(200);
      expect(all.body).toEqual({ stepKeys: [] });
    });

    it('only one of two alternative steps can be ticked (409), and the other works after un-ticking', async () => {
      const u = await newUser('pchoice');
      const PUBLIC = 's2_registrar_stamp';
      const PRIVATE = 's2b_supreme_council_stamp';
      await http().put(`/me/progress/${PUBLIC}`).set(as(u.token)).expect(200);
      const refused = await http()
        .put(`/me/progress/${PRIVATE}`)
        .set(as(u.token))
        .expect(409);
      expect((refused.body as { message: string }).message).toContain(
        'University registrar stamp',
      );
      const still = await http().get('/me/progress').set(as(u.token));
      expect(still.body).toEqual({ stepKeys: [PUBLIC] });
      await http()
        .delete(`/me/progress/${PUBLIC}`)
        .set(as(u.token))
        .expect(200);
      await http().put(`/me/progress/${PRIVATE}`).set(as(u.token)).expect(200);
      // another account is not affected by this one's choice
      const other = await newUser('pchoice2');
      await http()
        .put(`/me/progress/${PUBLIC}`)
        .set(as(other.token))
        .expect(200);
    });

    it('404 for a step that does not exist', async () => {
      const u = await newUser('pnone');
      await http().put('/me/progress/not_a_step').set(as(u.token)).expect(404);
    });

    it("user B sees none of user A's progress, and B changing theirs leaves A's alone", async () => {
      const a = await newUser('pa');
      const b = await newUser('pb');
      await http().put(`/me/progress/${A1}`).set(as(a.token)).expect(200);
      const bList = await http().get('/me/progress').set(as(b.token));
      expect(bList.body).toEqual({ stepKeys: [] });
      await http().put(`/me/progress/${A2}`).set(as(b.token)).expect(200);
      await http().delete(`/me/progress/${A1}`).set(as(b.token)).expect(200);
      await http().delete('/me/progress').set(as(b.token)).expect(200);
      const aList = await http().get('/me/progress').set(as(a.token));
      expect(aList.body).toEqual({ stepKeys: [A1] });
    });

    it('survives logging out and in, and removing a program from the checklist', async () => {
      const u = await newUser('prelog');
      await http().put(`/me/progress/${A1}`).set(as(u.token)).expect(200);
      await http()
        .put(`/me/shortlist/${programs[0]}`)
        .set(as(u.token))
        .expect(200);
      await http()
        .delete(`/me/shortlist/${programs[0]}`)
        .set(as(u.token))
        .expect(200);
      const login = await http()
        .post('/auth/login')
        .send({ username: `${RUN}_prelog`, password: PASSWORD })
        .expect(200);
      const token = (login.body as { accessToken: string }).accessToken;
      const res = await http().get('/me/progress').set(as(token)).expect(200);
      expect(res.body).toEqual({ stepKeys: [A1] });
    });

    it('deleting the account deletes its progress', async () => {
      const u = await newUser('pgone');
      await http().put(`/me/progress/${A1}`).set(as(u.token)).expect(200);
      const profile = await prisma.userProfile.findUniqueOrThrow({
        where: { userId: u.id },
      });
      await prisma.user.delete({ where: { id: u.id } });
      expect(
        await prisma.progress.count({ where: { profileId: profile.id } }),
      ).toBe(0);
    });
  });

  describe('accounts never share data', () => {
    it('user B sees none of user A’s profile or checklist', async () => {
      const a = await newUser('iso_a');
      const b = await newUser('iso_b');
      await http()
        .put('/me/profile')
        .set(as(a.token))
        .send(PROFILE)
        .expect(200);
      await http()
        .put(`/me/shortlist/${programs[0]}`)
        .set(as(a.token))
        .expect(200);

      const bProfile = await http().get('/me/profile').set(as(b.token));
      const bList = await http().get('/me/shortlist').set(as(b.token));
      expect(bProfile.body).toEqual({});
      expect(bList.body).toEqual({ programIds: [] });

      // B changing their own data does not touch A's.
      await http()
        .put('/me/profile')
        .set(as(b.token))
        .send({ ...PROFILE, gpa: 2 })
        .expect(200);
      await http().delete('/me/shortlist').set(as(b.token)).expect(200);
      const aProfile = await http().get('/me/profile').set(as(a.token));
      const aList = await http().get('/me/shortlist').set(as(a.token));
      expect(aProfile.body).toEqual(PROFILE);
      expect(aList.body).toEqual({ programIds: [programs[0]] });
    });

    it('the data survives logging out and in again', async () => {
      const a = await newUser('relog');
      await http()
        .put('/me/profile')
        .set(as(a.token))
        .send(PROFILE)
        .expect(200);
      const login = await http()
        .post('/auth/login')
        .send({ username: `${RUN}_relog`, password: PASSWORD })
        .expect(200);
      const token = (login.body as { accessToken: string }).accessToken;
      const res = await http().get('/me/profile').set(as(token)).expect(200);
      expect(res.body).toEqual(PROFILE);
    });

    it('deleting the account deletes its profile and checklist', async () => {
      const u = await newUser('gone');
      await http()
        .put('/me/profile')
        .set(as(u.token))
        .send(PROFILE)
        .expect(200);
      await http()
        .put(`/me/shortlist/${programs[0]}`)
        .set(as(u.token))
        .expect(200);
      const profile = await prisma.userProfile.findUniqueOrThrow({
        where: { userId: u.id },
      });

      await prisma.user.delete({ where: { id: u.id } });
      expect(await prisma.userProfile.count({ where: { userId: u.id } })).toBe(
        0,
      );
      expect(
        await prisma.shortlist.count({ where: { profileId: profile.id } }),
      ).toBe(0);
    });
  });
});
