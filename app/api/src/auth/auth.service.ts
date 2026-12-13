import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleVerifier } from './google-verifier';
import { hashPassword, verifyPassword } from './password';

// GM-41. Two tokens:
// - access token: a JWT, 15 minutes, sent as "Authorization: Bearer ...". The API checks it with
//   the secret alone, no database read. Short life = a stolen one is useless soon.
// - refresh token: 32 random bytes, 30 days, only in an httpOnly cookie. Trades in for a new access
//   token at POST /auth/refresh. Stored as a SHA-256 in `session`, so logout can kill it.
export const ACCESS_TOKEN_TTL = '15m';
export const SIGNUP_TICKET_TTL = '10m';
export const SESSION_DAYS = 30;

// The JWT "aud" (audience) claim says what a token is for. The guard accepts only "access", so a
// Google signup ticket (same secret) can never be used as a login.
export const ACCESS_AUDIENCE = 'access';
export const SIGNUP_AUDIENCE = 'google-signup';

// All the browser ever learns about a user.
export interface PublicUser {
  id: string;
  username: string;
}
const PUBLIC_USER = { id: true, username: true } as const;

// A finished login: what the browser gets in the body, plus the cookie the controller sets.
export interface LoggedIn {
  accessToken: string;
  user: PublicUser;
  refreshToken: string;
  expiresAt: Date;
}

// POST /auth/google either logs a known Google account in, or asks for a username first.
export type GoogleResult =
  | ({ needsUsername: false } & LoggedIn)
  | { needsUsername: true; signupTicket: string };

// One message for "no such user", "wrong password" and "this account has no password (Google)",
// so the login form never tells a stranger which of them it was.
const WRONG_LOGIN = 'Username or password is wrong';
const NOT_LOGGED_IN = 'Not logged in';

// The database keeps only this hash of a refresh token. SHA-256 (fast) is fine here, unlike for
// passwords: the token is 32 random bytes, so there is nothing to guess.
export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly googleVerifier: GoogleVerifier,
  ) {}

  async register(username: string, password: string): Promise<LoggedIn> {
    const passwordHash = await hashPassword(password);
    const user = await this.createUser({ username, passwordHash });
    return this.startSession(user);
  }

  async login(username: string, password: string): Promise<LoggedIn> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { ...PUBLIC_USER, passwordHash: true },
    });
    // A Google-only account has no password hash: same answer as a wrong password.
    if (!user?.passwordHash) throw new UnauthorizedException(WRONG_LOGIN);
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException(WRONG_LOGIN);
    }
    return this.startSession({ id: user.id, username: user.username });
  }

  // Known Google account: log in. New one: no user yet, only a 10-minute signed ticket holding the
  // Google id; the user is created in completeGoogle once a username is chosen. So the database
  // never holds a half-made account without a username.
  async google(credential: string): Promise<GoogleResult> {
    const googleId = await this.googleVerifier.verify(credential);
    if (!googleId) {
      throw new UnauthorizedException(
        'Google sign-in failed. Please try again.',
      );
    }
    const user = await this.prisma.user.findUnique({
      where: { googleId },
      select: PUBLIC_USER,
    });
    if (user)
      return { needsUsername: false, ...(await this.startSession(user)) };

    const signupTicket = await this.jwt.signAsync(
      {},
      {
        subject: googleId,
        audience: SIGNUP_AUDIENCE,
        expiresIn: SIGNUP_TICKET_TTL,
      },
    );
    return { needsUsername: true, signupTicket };
  }

  async completeGoogle(
    signupTicket: string,
    username: string,
  ): Promise<LoggedIn> {
    let googleId: string;
    try {
      // Checks our signature, the expiry and that it is a signup ticket (not an access token).
      const payload = await this.jwt.verifyAsync<{ sub: string }>(
        signupTicket,
        { audience: SIGNUP_AUDIENCE },
      );
      googleId = payload.sub;
    } catch {
      throw new UnauthorizedException(
        'This sign-up has expired. Please sign in with Google again.',
      );
    }
    // The same ticket sent twice (double click, two tabs): the account exists now, just log in.
    const existing = await this.prisma.user.findUnique({
      where: { googleId },
      select: PUBLIC_USER,
    });
    if (existing) return this.startSession(existing);

    return this.startSession(await this.createUser({ username, googleId }));
  }

  // Cookie in, fresh access token out. No new refresh token: see decisions (no rotation yet).
  async refresh(
    refreshToken: string | undefined,
  ): Promise<{ accessToken: string; user: PublicUser }> {
    if (!refreshToken) throw new UnauthorizedException(NOT_LOGGED_IN);
    const tokenHash = hashToken(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: { expiresAt: true, user: { select: PUBLIC_USER } },
    });
    if (!session) throw new UnauthorizedException(NOT_LOGGED_IN);
    if (session.expiresAt <= new Date()) {
      await this.prisma.session.deleteMany({ where: { tokenHash } }); // tidy up the dead row
      throw new UnauthorizedException(NOT_LOGGED_IN);
    }
    return {
      accessToken: await this.signAccess(session.user.id),
      user: session.user,
    };
  }

  // Deletes the session, so this refresh token stops working everywhere, not only in this browser.
  // deleteMany, not delete: an unknown token is fine (already logged out), not an error.
  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.session.deleteMany({
      where: { tokenHash: hashToken(refreshToken) },
    });
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER,
    });
    // A valid token for an account that no longer exists.
    if (!user) throw new UnauthorizedException(NOT_LOGGED_IN);
    return user;
  }

  private signAccess(userId: string): Promise<string> {
    return this.jwt.signAsync(
      {},
      {
        subject: userId,
        audience: ACCESS_AUDIENCE,
        expiresIn: ACCESS_TOKEN_TTL,
      },
    );
  }

  private async startSession(user: PublicUser): Promise<LoggedIn> {
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({
      data: { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt },
    });
    return {
      accessToken: await this.signAccess(user.id),
      user,
      refreshToken,
      expiresAt,
    };
  }

  // The unique index on username decides "taken", not a check before the insert: two people
  // registering the same name at the same moment would both pass a check, only one passes the index.
  private async createUser(data: {
    username: string;
    passwordHash?: string;
    googleId?: string;
  }): Promise<PublicUser> {
    try {
      return await this.prisma.user.create({ data, select: PUBLIC_USER });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        // Same shape as a validation error ({ fields }), so the form shows it under the username.
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message: ['This username is taken'],
          fields: { username: ['This username is taken'] },
        });
      }
      throw e;
    }
  }
}
