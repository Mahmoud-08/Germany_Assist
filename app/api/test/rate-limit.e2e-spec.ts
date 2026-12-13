import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { PrismaService } from './../src/prisma/prisma.service';

// End-to-end (GM-57): brute-force protection. It needs SMALL limits, and the limits are read from
// the environment when AppModule is loaded, so this file sets them first and only then imports the
// app (a dynamic import). Every other e2e file runs with huge limits (test-env.ts).
const RUN = `rl_${Date.now().toString(36)}`;
const name = (s: string) => `${RUN}_${s}`;
const PASSWORD = 'long enough password';

describe('Rate limits (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let realToken = ''; // the access token of the account made in the first test

  const http = () => request(app.getHttpServer());
  const login = (username: string, password = 'wrong password!') =>
    http().post('/auth/login').send({ username, password });

  beforeAll(async () => {
    process.env.RATE_LIMIT_LOGIN_USER = '3';
    process.env.RATE_LIMIT_LOGIN_IP = '20';
    process.env.RATE_LIMIT_REGISTER_IP = '3';
    process.env.RATE_LIMIT_RESET = '2';
    process.env.RATE_LIMIT_SENSITIVE = '2';
    const { AppModule } = await import('./../src/app.module');
    const { configureApp } = await import('./../src/app.setup');
    const { PrismaService: Prisma } =
      await import('./../src/prisma/prisma.service');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(Prisma);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: { startsWith: RUN } } });
    await app.close();
  });

  it('login: the 4th try for one username is a 429, real account or not', async () => {
    // The limit is per username, so two different names do not share a budget.
    const made = await http()
      .post('/auth/register')
      .send({ username: name('real'), password: PASSWORD })
      .expect(201);
    realToken = (made.body as { accessToken: string }).accessToken;
    for (const user of [name('real'), name('ghost')]) {
      for (let i = 0; i < 3; i++) await login(user).expect(401);
      const blocked = await login(user).expect(429);
      expect((blocked.body as { message: string }).message).toMatch(
        /^Too many attempts/,
      );
      // The throttler adds the throttler's name: "Retry-After-login-user".
      expect(
        Object.keys(blocked.headers).some((h) => h.startsWith('retry-after')),
      ).toBe(true);
    }
    // Even the right password is refused while blocked: the limit comes before the check.
    await login(name('real'), PASSWORD).expect(429);
  });

  it('login: counts the name in any letter case as one', async () => {
    for (let i = 0; i < 3; i++) await login(name('Case')).expect(401);
    await login(name('CASE')).expect(429);
  });

  it('login: a per-IP limit stops one address trying many names', async () => {
    // 20 per IP; the two tests above used 13 of them. Distinct names never hit the per-name limit.
    let blocked = false;
    for (let i = 0; i < 15 && !blocked; i++) {
      const res = await login(name(`spray${i}`));
      if (res.status === 429) blocked = true;
      else expect(res.status).toBe(401);
    }
    expect(blocked).toBe(true);
  });

  it('register: the 4th sign-up from one address in the window is a 429', async () => {
    // This file already registered 1 account above; the limit is 3.
    await http()
      .post('/auth/register')
      .send({ username: name('r2'), password: PASSWORD })
      .expect(201);
    await http()
      .post('/auth/register')
      .send({ username: name('r3'), password: PASSWORD })
      .expect(201);
    await http()
      .post('/auth/register')
      .send({ username: name('r4'), password: PASSWORD })
      .expect(429);
  });

  it('reset-password: limited per username, so a recovery code cannot be guessed', async () => {
    const send = () =>
      http()
        .post('/auth/reset-password')
        .send({
          username: name('real'),
          recoveryCode: 'AAAA-BBBB-CCCC-DDDD',
          newPassword: PASSWORD,
        });
    await send().expect(401);
    await send().expect(401);
    await send().expect(429);
  });

  it('routes that check your password: 2 wrong tries per account, then a 429', async () => {
    // RATE_LIMIT_SENSITIVE is 2 here. A wrong password is a 400 (field error), never a 401.
    const guess = () =>
      http()
        .post('/auth/recovery-code')
        .set('Authorization', `Bearer ${realToken}`)
        .send({ password: 'wrong password!' });
    await guess().expect(400);
    await guess().expect(400);
    await guess().expect(429);
    // The limit is per account: this is not a global switch-off for everybody.
    await http()
      .post('/auth/delete-account')
      .set('Authorization', `Bearer ${realToken}`)
      .send({ confirmUsername: name('real'), password: PASSWORD })
      .expect(429); // same account, same bucket
  });

  it('routes that are not password guesses are never throttled', async () => {
    for (let i = 0; i < 15; i++) {
      await http().post('/auth/refresh').expect(401); // 401 (no cookie), never 429
    }
    await http().get('/health').expect(200);
  });
});
