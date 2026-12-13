import { Test } from '@nestjs/testing';
import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { AuthGuard } from './../src/auth/auth.guard';
import { AuthModule } from './../src/auth/auth.module';
import { GoogleVerifier } from './../src/auth/google-verifier';
import { Roles } from './../src/auth/roles.decorator';
import { RolesGuard } from './../src/auth/roles.guard';
import { SessionCleanupService } from './../src/auth/session-cleanup.service';
import { PrismaService } from './../src/prisma/prisma.service';

// End-to-end (GM-57): refresh-token rotation, the recovery code, changing and deleting an account,
// session cleanup, roles. (The rate limits have their own file: they need small limits.)
// Every username starts with this run's prefix and afterAll deletes exactly those users.
const RUN = `sec_${Date.now().toString(36)}`;
const name = (s: string) => `${RUN}_${s}`;
const PASSWORD = 'long enough password';
const NEW_PASSWORD = 'a brand new password';

class FakeGoogle {
  verify(credential: string): Promise<string | null> {
    return Promise.resolve(
      credential.startsWith('google-ok:') ? credential.slice(10) : null,
    );
  }
}

interface Registered {
  accessToken: string;
  user: { id: string; username: string };
  recoveryCode: string;
}

// No real route uses @Roles yet (GM-34 and GM-36 will), so the test brings its own.
@Controller('security-probe')
class ProbeController {
  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  admin() {
    return { ok: true };
  }

  @Get('staff')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('reviewer', 'admin')
  staff() {
    return { ok: true };
  }
}

describe('Account security (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => `Bearer ${token}`;
  const cookieLine = (res: request.Response): string | undefined =>
    (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) =>
      c.startsWith('ga_refresh='),
    );
  const cookiePair = (res: request.Response) => {
    const line = cookieLine(res);
    if (!line) throw new Error('no ga_refresh cookie was set');
    return line.split(';')[0];
  };

  // Registers a password account and returns what a browser would hold afterwards.
  async function signUp(short: string) {
    const res = await http()
      .post('/auth/register')
      .send({ username: name(short), password: PASSWORD })
      .expect(201);
    const body = res.body as Registered;
    return {
      ...body,
      cookie: cookiePair(res),
      username: name(short),
      id: body.user.id,
    };
  }
  const sessionCount = (userId: string) =>
    prisma.session.count({ where: { userId } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, AuthModule],
      controllers: [ProbeController],
    })
      .overrideProvider(GoogleVerifier)
      .useValue(new FakeGoogle())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: { startsWith: RUN } } });
    await app.close();
  });

  describe('security headers', () => {
    it('sends the helmet headers', async () => {
      const res = await http().get('/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['strict-transport-security']).toBeDefined();
    });
  });

  describe('refresh-token rotation', () => {
    it('gives a new cookie on every refresh and kills the old one after the grace window', async () => {
      const a = await signUp('rot1');
      const r1 = await http()
        .post('/auth/refresh')
        .set('Cookie', a.cookie)
        .expect(200);
      const second = cookiePair(r1);
      expect(second).not.toBe(a.cookie);
      expect(JSON.stringify(r1.body)).not.toContain('refresh');
      // One row per login: rotation swaps the hash, it does not add rows.
      expect(await sessionCount(a.id)).toBe(1);

      // The new cookie works and rotates again.
      const r2 = await http()
        .post('/auth/refresh')
        .set('Cookie', second)
        .expect(200);
      expect(cookiePair(r2)).not.toBe(second);
    });

    it('accepts the previous token inside 30 seconds (two tabs), without a new cookie', async () => {
      const a = await signUp('rot2');
      const first = await http()
        .post('/auth/refresh')
        .set('Cookie', a.cookie)
        .expect(200);
      // Second tab still holds the old cookie.
      const late = await http()
        .post('/auth/refresh')
        .set('Cookie', a.cookie)
        .expect(200);
      expect(cookieLine(late)).toBeUndefined();
      expect((late.body as Registered).accessToken).toBeTruthy();
      // The first tab's new cookie is still the live one.
      await http()
        .post('/auth/refresh')
        .set('Cookie', cookiePair(first))
        .expect(200);
    });

    it('a truly concurrent double refresh does not log the user out', async () => {
      const a = await signUp('rot3');
      const [x, y] = await Promise.all([
        http().post('/auth/refresh').set('Cookie', a.cookie),
        http().post('/auth/refresh').set('Cookie', a.cookie),
      ]);
      expect([x.status, y.status]).toEqual([200, 200]);
      expect(await sessionCount(a.id)).toBe(1);
    });

    it('the previous token used AFTER the window is theft: every session of the user is deleted', async () => {
      const a = await signUp('rot4');
      // A second login of the same user, on "another device".
      const other = await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
      expect(await sessionCount(a.id)).toBe(2);

      const fresh = await http()
        .post('/auth/refresh')
        .set('Cookie', a.cookie)
        .expect(200);
      // Age the rotation past the 30 s window.
      await prisma.session.updateMany({
        where: { previousTokenHash: { not: null } },
        data: { rotatedAt: new Date(Date.now() - 60_000) },
      });

      await http().post('/auth/refresh').set('Cookie', a.cookie).expect(401);
      expect(await sessionCount(a.id)).toBe(0);
      // Both the thief's and the real user's tokens are dead, and so is the other device.
      await http()
        .post('/auth/refresh')
        .set('Cookie', cookiePair(fresh))
        .expect(401);
      await http()
        .post('/auth/refresh')
        .set('Cookie', cookiePair(other))
        .expect(401);
    });
  });

  describe('recovery code', () => {
    it('register returns a code once; only its hash is stored', async () => {
      const a = await signUp('rec1');
      expect(a.recoveryCode).toMatch(/^([0-9A-Z]{4}-){3}[0-9A-Z]{4}$/);
      const row = await prisma.user.findUniqueOrThrow({
        where: { id: a.id },
        select: { recoveryCodeHash: true },
      });
      expect(row.recoveryCodeHash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(row)).not.toContain(a.recoveryCode);
      // Not offered again: login does not return it.
      const again = await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
      expect(JSON.stringify(again.body)).not.toContain('recoveryCode');
    });

    it('resets the password with the code, issues a new code and ends all sessions', async () => {
      const a = await signUp('rec2');
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
      expect(await sessionCount(a.id)).toBe(2);

      const res = await http()
        .post('/auth/reset-password')
        .send({
          username: a.username.toUpperCase(),
          // a sloppy way to type it
          recoveryCode: a.recoveryCode.toLowerCase().replace(/-/g, ' '),
          newPassword: NEW_PASSWORD,
        })
        .expect(200);
      const newCode = (res.body as { recoveryCode: string }).recoveryCode;
      expect(newCode).not.toBe(a.recoveryCode);
      expect(await sessionCount(a.id)).toBe(0);

      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(401);
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: NEW_PASSWORD })
        .expect(200);

      // The used code is dead; the new one works.
      await http()
        .post('/auth/reset-password')
        .send({
          username: a.username,
          recoveryCode: a.recoveryCode,
          newPassword: PASSWORD,
        })
        .expect(401);
      await http()
        .post('/auth/reset-password')
        .send({
          username: a.username,
          recoveryCode: newCode,
          newPassword: PASSWORD,
        })
        .expect(200);
    });

    it('answers every kind of failure with the same 401', async () => {
      const a = await signUp('rec3');
      // A Google-only account: it has no password and no recovery code.
      const ticket = (
        await http()
          .post('/auth/google')
          .send({ credential: `google-ok:${RUN}-g-rec` })
          .expect(200)
      ).body as { signupTicket: string };
      await http()
        .post('/auth/google/complete')
        .send({ signupTicket: ticket.signupTicket, username: name('grec') })
        .expect(201);

      const attempts = [
        { username: a.username, recoveryCode: 'AAAA-BBBB-CCCC-DDDD' }, // wrong code
        { username: a.username, recoveryCode: 'nonsense' }, // not even a code shape
        { username: name('nobody'), recoveryCode: a.recoveryCode }, // unknown user
        { username: name('grec'), recoveryCode: a.recoveryCode }, // Google-only account
      ];
      const messages = new Set<string>();
      for (const body of attempts) {
        const res = await http()
          .post('/auth/reset-password')
          .send({ ...body, newPassword: NEW_PASSWORD })
          .expect(401);
        messages.add((res.body as { message: string }).message);
      }
      expect([...messages]).toEqual(['Username or recovery code is wrong']);
      // None of it changed the password.
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
    });

    it('the same code sent twice at once works only once', async () => {
      const a = await signUp('rec4');
      const send = () =>
        http().post('/auth/reset-password').send({
          username: a.username,
          recoveryCode: a.recoveryCode,
          newPassword: NEW_PASSWORD,
        });
      const [x, y] = await Promise.all([send(), send()]);
      expect([x.status, y.status].sort()).toEqual([200, 401]);
    });

    it('a new code needs the password and kills the old code', async () => {
      const a = await signUp('rec5');
      await http()
        .post('/auth/recovery-code')
        .set('Authorization', bearer(a.accessToken))
        .send({ password: 'wrong password!' })
        .expect(400)
        .expect((r) => {
          expect((r.body as { fields: object }).fields).toEqual({
            password: ['Password is wrong'],
          });
        });
      await http()
        .post('/auth/recovery-code')
        .send({ password: PASSWORD })
        .expect(401);

      const res = await http()
        .post('/auth/recovery-code')
        .set('Authorization', bearer(a.accessToken))
        .send({ password: PASSWORD })
        .expect(200);
      const fresh = (res.body as { recoveryCode: string }).recoveryCode;
      await http()
        .post('/auth/reset-password')
        .send({
          username: a.username,
          recoveryCode: a.recoveryCode,
          newPassword: NEW_PASSWORD,
        })
        .expect(401);
      await http()
        .post('/auth/reset-password')
        .send({
          username: a.username,
          recoveryCode: fresh,
          newPassword: NEW_PASSWORD,
        })
        .expect(200);
    });
  });

  describe('timing: unknown user still costs one hash', () => {
    it('login for a name that does not exist takes about as long as a wrong password', async () => {
      const a = await signUp('time1');
      const time = async (username: string) => {
        const t0 = process.hrtime.bigint();
        await http()
          .post('/auth/login')
          .send({ username, password: 'wrong password!' })
          .expect(401);
        return Number(process.hrtime.bigint() - t0) / 1e6;
      };
      await time(a.username); // warm up
      let known = Infinity;
      let unknown = Infinity;
      for (let i = 0; i < 3; i++) {
        known = Math.min(known, await time(a.username));
        unknown = Math.min(unknown, await time(name('nobody_here')));
      }
      // Without the dummy hash the unknown name answers in ~2 ms and the real one in ~40 ms+.
      expect(unknown).toBeGreaterThan(known * 0.5);
    });
  });

  describe('change password, change username, log out everywhere', () => {
    it('change-password keeps this session, ends the others, checks the current password', async () => {
      const a = await signUp('chg1');
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
      expect(await sessionCount(a.id)).toBe(2);

      await http()
        .post('/auth/change-password')
        .set('Authorization', bearer(a.accessToken))
        .set('Cookie', a.cookie)
        .send({ currentPassword: 'wrong password!', newPassword: NEW_PASSWORD })
        .expect(400);
      expect(await sessionCount(a.id)).toBe(2);

      await http()
        .post('/auth/change-password')
        .set('Authorization', bearer(a.accessToken))
        .set('Cookie', a.cookie)
        .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
        .expect(204);
      expect(await sessionCount(a.id)).toBe(1);
      // This browser stays logged in; the password really changed.
      await http().post('/auth/refresh').set('Cookie', a.cookie).expect(200);
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(401);
    });

    it('change-username renames, lowercases and refuses a taken name', async () => {
      const a = await signUp('chg2');
      const b = await signUp('chg3');
      const res = await http()
        .post('/auth/change-username')
        .set('Authorization', bearer(a.accessToken))
        .send({ username: name('Renamed') })
        .expect(200);
      expect((res.body as { username: string }).username).toBe(name('renamed'));
      await http()
        .post('/auth/change-username')
        .set('Authorization', bearer(a.accessToken))
        .send({ username: b.username })
        .expect(409);
      await http()
        .post('/auth/login')
        .send({ username: name('renamed'), password: PASSWORD })
        .expect(200);
    });

    it('logout-all ends every session and clears the cookie', async () => {
      const a = await signUp('chg4');
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
      const res = await http()
        .post('/auth/logout-all')
        .set('Authorization', bearer(a.accessToken))
        .expect(204);
      expect(cookieLine(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(await sessionCount(a.id)).toBe(0);
      await http().post('/auth/refresh').set('Cookie', a.cookie).expect(401);
    });

    it('all of these refuse a request without a login', async () => {
      for (const path of [
        'change-password',
        'change-username',
        'logout-all',
        'delete-account',
        'recovery-code',
      ]) {
        await http().post(`/auth/${path}`).send({}).expect(401);
      }
    });
  });

  describe('GET /auth/account', () => {
    it('says which options apply, without leaking any hash', async () => {
      const a = await signUp('acc1');
      const res = await http()
        .get('/auth/account')
        .set('Authorization', bearer(a.accessToken))
        .expect(200);
      expect(res.body).toEqual({
        id: a.id,
        username: a.username,
        hasPassword: true,
        hasRecoveryCode: true,
      });
      await http().get('/auth/account').expect(401);
    });
  });

  describe('delete account', () => {
    it('needs the right username and password, then removes the account and all its data', async () => {
      const a = await signUp('del1');
      const [program] = await prisma.program.findMany({ take: 1 });
      await http()
        .put('/me/profile')
        .set('Authorization', bearer(a.accessToken))
        .send({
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
        })
        .expect(200);
      await http()
        .put(`/me/shortlist/${program.id}`)
        .set('Authorization', bearer(a.accessToken))
        .expect(200);

      const del = (body: object) =>
        http()
          .post('/auth/delete-account')
          .set('Authorization', bearer(a.accessToken))
          .send(body);
      await del({ confirmUsername: a.username }).expect(400); // password missing
      await del({
        confirmUsername: a.username,
        password: 'wrong password!',
      }).expect(400);
      await del({ confirmUsername: 'someone_else', password: PASSWORD }).expect(
        400,
      );
      expect(await prisma.user.count({ where: { id: a.id } })).toBe(1);

      const res = await del({
        confirmUsername: a.username.toUpperCase(),
        password: PASSWORD,
      }).expect(204);
      expect(cookieLine(res)).toMatch(/Expires=Thu, 01 Jan 1970/);

      expect(await prisma.user.count({ where: { id: a.id } })).toBe(0);
      expect(await sessionCount(a.id)).toBe(0);
      expect(await prisma.userProfile.count({ where: { userId: a.id } })).toBe(
        0,
      );
      expect(
        await prisma.shortlist.count({
          where: { programId: program.id, profile: { userId: a.id } },
        }),
      ).toBe(0);
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(401);
    });

    it('a Google-only account confirms by typing its username (no password)', async () => {
      const ticket = (
        await http()
          .post('/auth/google')
          .send({ credential: `google-ok:${RUN}-g-del` })
          .expect(200)
      ).body as { signupTicket: string };
      const done = await http()
        .post('/auth/google/complete')
        .send({ signupTicket: ticket.signupTicket, username: name('gdel') })
        .expect(201);
      const token = (done.body as { accessToken: string }).accessToken;

      await http()
        .post('/auth/delete-account')
        .set('Authorization', bearer(token))
        .send({ confirmUsername: 'nope' })
        .expect(400);
      await http()
        .post('/auth/delete-account')
        .set('Authorization', bearer(token))
        .send({ confirmUsername: name('gdel') })
        .expect(204);
      expect(
        await prisma.user.count({ where: { username: name('gdel') } }),
      ).toBe(0);
    });
  });

  describe('session cleanup', () => {
    it('deletes expired sessions and keeps live ones', async () => {
      const a = await signUp('clean1');
      await http()
        .post('/auth/login')
        .send({ username: a.username, password: PASSWORD })
        .expect(200);
      const [one] = await prisma.session.findMany({ where: { userId: a.id } });
      await prisma.session.update({
        where: { id: one.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await app.get(SessionCleanupService).run();
      const left = await prisma.session.findMany({ where: { userId: a.id } });
      expect(left).toHaveLength(1);
      expect(left[0].id).not.toBe(one.id);
    });
  });

  describe('roles', () => {
    it('a new account is a plain user; the guard refuses it and follows the database at once', async () => {
      const a = await signUp('role1');
      const get = (path: string) =>
        http()
          .get(`/security-probe/${path}`)
          .set('Authorization', bearer(a.accessToken));
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: a.id } })).role,
      ).toBe('user');
      await http().get('/security-probe/admin').expect(401); // no login
      await get('admin').expect(403);
      await get('staff').expect(403);

      await prisma.user.update({
        where: { id: a.id },
        data: { role: 'reviewer' },
      });
      await get('staff').expect(200); // the SAME access token, no new login needed
      await get('admin').expect(403);

      await prisma.user.update({
        where: { id: a.id },
        data: { role: 'admin' },
      });
      await get('admin').expect(200);

      await prisma.user.update({ where: { id: a.id }, data: { role: 'user' } });
      await get('admin').expect(403); // revoked: stops working immediately
    });
  });
});
