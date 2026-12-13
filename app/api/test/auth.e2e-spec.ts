import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';
import { GoogleVerifier } from './../src/auth/google-verifier';
import { PrismaService } from './../src/prisma/prisma.service';

// End-to-end (GM-41): the real app, the real validation pipe, the test database.
// Google is replaced by a fake: a credential "google-ok:<id>" is a valid Google sign-in for <id>,
// anything else is refused. Every username starts with this run's prefix, so a re-run never
// collides with leftovers, and afterAll deletes exactly what this file created.
const RUN = `e2e_${Date.now().toString(36)}`;
const name = (s: string) => `${RUN}_${s}`; // stays under 30 characters
const PASSWORD = 'long enough password';

class FakeGoogle {
  verify(credential: string): Promise<string | null> {
    return Promise.resolve(
      credential.startsWith('google-ok:') ? credential.slice(10) : null,
    );
  }
}

interface LoginBody {
  accessToken: string;
  user: { id: string; username: string };
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;

  const http = () => request(app.getHttpServer());
  const register = (username: string, password = PASSWORD) =>
    http().post('/auth/register').send({ username, password });
  const login = (username: string, password = PASSWORD) =>
    http().post('/auth/login').send({ username, password });

  // The refresh cookie as the browser would store it, from a Set-Cookie header.
  const refreshCookie = (res: request.Response): string => {
    const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
    const line = raw?.find((c) => c.startsWith('ga_refresh='));
    if (!line) throw new Error('no ga_refresh cookie was set');
    return line;
  };
  const cookiePair = (line: string) => line.split(';')[0]; // "ga_refresh=<token>"

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GoogleVerifier)
      .useValue(new FakeGoogle())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService, { strict: false });
  });

  afterAll(async () => {
    // Sessions go with their user (ON DELETE CASCADE).
    await prisma.user.deleteMany({ where: { username: { startsWith: RUN } } });
    await app.close();
  });

  describe('register', () => {
    it('creates the account, returns an access token and sets the refresh cookie', async () => {
      const res = await register(name('reg')).expect(201);
      const body = res.body as LoginBody;
      expect(body.user.username).toBe(name('reg'));
      expect(typeof body.accessToken).toBe('string');
      // The refresh token travels only in the cookie, never in the JSON.
      expect(JSON.stringify(res.body)).not.toContain('refresh');

      const cookie = refreshCookie(res);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Strict/i);
      expect(cookie).toMatch(/Path=\/auth/i);

      // Stored hashed: the database never holds the password or the token itself.
      const user = await prisma.user.findUniqueOrThrow({
        where: { username: name('reg') },
        include: { sessions: true },
      });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      const token = cookiePair(cookie).split('=')[1];
      expect(user.sessions).toHaveLength(1);
      expect(user.sessions[0].tokenHash).not.toBe(token);
    });

    it('stores the username lowercased, so a different case is the same name', async () => {
      const res = await register(`  ${name('Case')}  `).expect(201);
      expect((res.body as LoginBody).user.username).toBe(name('case'));

      const again = await register(name('CASE')).expect(409);
      expect(again.body).toMatchObject({
        fields: { username: ['This username is taken'] },
      });
    });

    it('names the wrong field on a bad username or a short password', async () => {
      const res = await register('a!', 'short').expect(400);
      const fields = (res.body as { fields: Record<string, string[]> }).fields;
      expect(Object.keys(fields).sort()).toEqual(['password', 'username']);
    });
  });

  describe('login', () => {
    beforeAll(async () => {
      await register(name('login')).expect(201);
    });

    it('logs in with the right password, in any letter case of the username', async () => {
      const res = await login(name('LOGIN')).expect(200);
      expect((res.body as LoginBody).user.username).toBe(name('login'));
      refreshCookie(res);
    });

    it('gives the same 401 for a wrong password and an unknown username', async () => {
      const wrong = await login(name('login'), 'wrong password!').expect(401);
      const unknown = await login(name('nobody')).expect(401);
      expect((wrong.body as { message: string }).message).toBe(
        'Username or password is wrong',
      );
      expect((unknown.body as { message: string }).message).toBe(
        'Username or password is wrong',
      );
    });
  });

  describe('protected route GET /auth/me', () => {
    let user: LoginBody['user'];
    let accessToken: string;

    beforeAll(async () => {
      const res = await register(name('me')).expect(201);
      ({ user, accessToken } = res.body as LoginBody);
    });

    it('needs a token', async () => {
      await http().get('/auth/me').expect(401);
    });

    it('answers with the user for a valid token', async () => {
      const res = await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(res.body).toEqual(user);
    });

    it('refuses an expired access token', async () => {
      const expired = await jwt.signAsync(
        { exp: Math.floor(Date.now() / 1000) - 60 },
        { subject: user.id, audience: 'access' },
      );
      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${expired}`)
        .expect(401);
    });

    it('refuses a token signed with another secret', async () => {
      const forged = new JwtService({ secret: 'x'.repeat(40) }).sign(
        {},
        { subject: user.id, audience: 'access', expiresIn: '15m' },
      );
      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });
  });

  describe('refresh and logout', () => {
    it('trades the cookie for a new access token, until logout', async () => {
      const reg = await register(name('refresh')).expect(201);
      const cookie = cookiePair(refreshCookie(reg));

      const res = await http()
        .post('/auth/refresh')
        .set('Cookie', cookie)
        .expect(200);
      const body = res.body as LoginBody;
      expect(body.user.username).toBe(name('refresh'));
      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(200);
      // Since GM-57 every refresh rotates the token: the browser now holds the NEW cookie.
      const newCookie = cookiePair(refreshCookie(res));
      expect(newCookie).not.toBe(cookie);

      const out = await http()
        .post('/auth/logout')
        .set('Cookie', newCookie)
        .expect(204);
      // The browser is told to drop the cookie (an expiry date in the past).
      expect(refreshCookie(out)).toMatch(/Expires=Thu, 01 Jan 1970/);
      // And the server forgot the session: the old cookie no longer works anywhere.
      await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
    });

    it('refuses a missing cookie', async () => {
      await http().post('/auth/refresh').expect(401);
    });

    it('refuses an expired session and deletes it', async () => {
      const reg = await register(name('expired')).expect(201);
      const cookie = cookiePair(refreshCookie(reg));
      const { id } = (reg.body as LoginBody).user;
      await prisma.session.updateMany({
        where: { userId: id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
      expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    });
  });

  describe('Google', () => {
    const googleId = `${RUN}-google-1`;

    it('asks a new Google account for a username, without creating a user yet', async () => {
      const res = await http()
        .post('/auth/google')
        .send({ credential: `google-ok:${googleId}` })
        .expect(200);
      expect(res.body).toMatchObject({ needsUsername: true });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(await prisma.user.count({ where: { googleId } })).toBe(0);
    });

    it('creates the account once a username is chosen, then logs straight in next time', async () => {
      const first = await http()
        .post('/auth/google')
        .send({ credential: `google-ok:${googleId}` })
        .expect(200);
      const { signupTicket } = first.body as { signupTicket: string };

      // A ticket is not a login: the guard refuses it.
      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${signupTicket}`)
        .expect(401);

      const done = await http()
        .post('/auth/google/complete')
        .send({ signupTicket, username: name('Goo') })
        .expect(201);
      expect((done.body as LoginBody).user.username).toBe(name('goo'));
      refreshCookie(done);

      // Same ticket again (double click): logs in to the same account, no second user.
      const twice = await http()
        .post('/auth/google/complete')
        .send({ signupTicket, username: name('other') })
        .expect(201);
      expect((twice.body as LoginBody).user.username).toBe(name('goo'));

      const back = await http()
        .post('/auth/google')
        .send({ credential: `google-ok:${googleId}` })
        .expect(200);
      expect(back.body).toMatchObject({
        needsUsername: false,
        user: { username: name('goo') },
      });
      refreshCookie(back);

      // A Google account has no password: password login fails like any wrong password.
      await login(name('goo'), 'anything at all').expect(401);
    });

    it('refuses a taken username at the choose step', async () => {
      await register(name('taken')).expect(201);
      const first = await http()
        .post('/auth/google')
        .send({ credential: `google-ok:${RUN}-google-2` })
        .expect(200);
      const { signupTicket } = first.body as { signupTicket: string };
      await http()
        .post('/auth/google/complete')
        .send({ signupTicket, username: name('taken') })
        .expect(409);
    });

    it('refuses an expired ticket', async () => {
      const expired = await jwt.signAsync(
        { exp: Math.floor(Date.now() / 1000) - 60 },
        { subject: `${RUN}-google-3`, audience: 'google-signup' },
      );
      await http()
        .post('/auth/google/complete')
        .send({ signupTicket: expired, username: name('late') })
        .expect(401);
    });

    it('refuses an access token used as a ticket', async () => {
      const reg = await register(name('swap')).expect(201);
      await http()
        .post('/auth/google/complete')
        .send({
          signupTicket: (reg.body as LoginBody).accessToken,
          username: name('swap2'),
        })
        .expect(401);
    });

    it('refuses a credential Google does not accept', async () => {
      await http()
        .post('/auth/google')
        .send({ credential: 'not-a-google-token' })
        .expect(401);
    });
  });
});
