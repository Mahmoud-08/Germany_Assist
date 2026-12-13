import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleVerifier } from './google-verifier';
import { hashPassword, verifyAgainstDummy, verifyPassword } from './password';
import { generateRecoveryCode, hashRecoveryCode } from './recovery-code';

// GM-41. Two tokens:
// - access token: a JWT, 15 minutes, sent as "Authorization: Bearer ...". The API checks it with
//   the secret alone, no database read. Short life = a stolen one is useless soon.
// - refresh token: 32 random bytes, 30 days, only in an httpOnly cookie. Trades in for a new access
//   token at POST /auth/refresh. Stored as a SHA-256 in `session`, so logout can kill it.
export const ACCESS_TOKEN_TTL = '15m';
export const SIGNUP_TICKET_TTL = '10m';
export const SESSION_DAYS = 30;
// GM-57. After a refresh token is swapped for a new one, the old one still works for this long
// (two tabs refreshing at the same moment both hold the old cookie). Later = it was stolen.
export const ROTATION_GRACE_MS = 30_000;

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

export interface AccountInfo extends PublicUser {
  hasPassword: boolean;
  hasRecoveryCode: boolean;
}

// A finished login: what the browser gets in the body, plus the cookie the controller sets.
export interface LoggedIn {
  accessToken: string;
  user: PublicUser;
  refreshToken: string;
  expiresAt: Date;
}

// Register also hands out the recovery code. It exists in plain text only in this one answer.
export type Registered = LoggedIn & { recoveryCode: string };

// POST /auth/refresh: a new access token, and (unless this was a late second tab) a new refresh
// token for the controller to put in the cookie.
export interface Refreshed {
  accessToken: string;
  user: PublicUser;
  rotated?: { refreshToken: string; expiresAt: Date };
}

// POST /auth/google either logs a known Google account in, or asks for a username first.
export type GoogleResult =
  | ({ needsUsername: false } & LoggedIn)
  | { needsUsername: true; signupTicket: string };

// One message for "no such user", "wrong password" and "this account has no password (Google)",
// so the login form never tells a stranger which of them it was.
const WRONG_LOGIN = 'Username or password is wrong';
const NOT_LOGGED_IN = 'Not logged in';
// Same idea for the recovery-code reset: unknown name, Google-only account, no code, wrong code.
const WRONG_RESET = 'Username or recovery code is wrong';

// A 400 shaped like a validation error ({ fields }), so the web form shows the message under the
// right input. Used for "your current password is wrong": NOT a 401, because the web app treats a
// 401 as "your login expired" and would try to refresh and log you out.
const fieldError = (field: string, message: string) =>
  new BadRequestException({
    statusCode: 400,
    error: 'Bad Request',
    message: [message],
    fields: { [field]: [message] },
  });

// Compares two hex hashes of the same length without stopping at the first difference.
const sameHash = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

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

  async register(username: string, password: string): Promise<Registered> {
    const passwordHash = await hashPassword(password);
    const recoveryCode = generateRecoveryCode();
    const user = await this.createUser({
      username,
      passwordHash,
      recoveryCodeHash: hashRecoveryCode(recoveryCode)!,
    });
    return { ...(await this.startSession(user)), recoveryCode };
  }

  async login(username: string, password: string): Promise<LoggedIn> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { ...PUBLIC_USER, passwordHash: true },
    });
    // No such user, or a Google-only account (no password hash): same answer as a wrong password,
    // and the same TIME: we still hash once, so a stopwatch cannot tell the names apart (GM-57).
    if (!user?.passwordHash) {
      await verifyAgainstDummy(password);
      throw new UnauthorizedException(WRONG_LOGIN);
    }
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

  // GM-57: refresh-token rotation. Every refresh swaps the cookie's token for a NEW one (same
  // session row, same 30-day end), and the old hash is kept next to it as "previous".
  //   - the current token: rotate, hand out access token + new cookie;
  //   - the previous token, within 30 s: a second tab that had not seen the new cookie yet. Access
  //     token only, no new cookie (the first tab's response already set it);
  //   - the previous token, later: somebody used a token that was already replaced = two parties
  //     hold copies = assume theft, delete ALL this user's sessions (everyone logs in again).
  // Known limit: only the one previous token is remembered, not the whole chain.
  async refresh(refreshToken: string | undefined): Promise<Refreshed> {
    if (!refreshToken) throw new UnauthorizedException(NOT_LOGGED_IN);
    const tokenHash = hashToken(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, expiresAt: true, user: { select: PUBLIC_USER } },
    });
    if (!session) return this.refreshWithPreviousToken(tokenHash);
    if (session.expiresAt <= new Date()) {
      await this.prisma.session.deleteMany({ where: { tokenHash } }); // tidy up the dead row
      throw new UnauthorizedException(NOT_LOGGED_IN);
    }

    const next = randomBytes(32).toString('base64url');
    // Atomic: "where tokenHash is still the old one". Of two refreshes arriving together only one
    // changes the row (count 1); the other sees count 0 and is handled as a late second tab.
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, tokenHash },
      data: {
        tokenHash: hashToken(next),
        previousTokenHash: tokenHash,
        rotatedAt: new Date(),
      },
    });
    if (count === 0) return this.refreshWithPreviousToken(tokenHash);
    return {
      accessToken: await this.signAccess(session.user.id),
      user: session.user,
      rotated: { refreshToken: next, expiresAt: session.expiresAt },
    };
  }

  // The token matched no current session: it is the previous token of some session, or nothing.
  private async refreshWithPreviousToken(
    tokenHash: string,
  ): Promise<Refreshed> {
    const session = await this.prisma.session.findFirst({
      where: { previousTokenHash: tokenHash },
      select: {
        userId: true,
        rotatedAt: true,
        expiresAt: true,
        user: { select: PUBLIC_USER },
      },
    });
    if (!session) throw new UnauthorizedException(NOT_LOGGED_IN);
    if (session.expiresAt <= new Date()) {
      throw new UnauthorizedException(NOT_LOGGED_IN);
    }
    const age = Date.now() - (session.rotatedAt?.getTime() ?? 0);
    if (age > ROTATION_GRACE_MS) {
      await this.prisma.session.deleteMany({
        where: { userId: session.userId },
      });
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
    const h = hashToken(refreshToken);
    await this.prisma.session.deleteMany({
      where: {
        OR: [
          { tokenHash: h },
          // The token that was swapped out a moment ago (the 30 s window): the same browser, a
          // request that was still in flight. Later than that it is nobody's business.
          {
            previousTokenHash: h,
            rotatedAt: { gt: new Date(Date.now() - ROTATION_GRACE_MS) },
          },
        ],
      },
    });
  }

  // GM-57. "Log out everywhere": every session of this account. Access tokens already handed out
  // keep working until they expire (at most 15 minutes): a JWT is not checked against the database.
  async logoutAll(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  // GM-57. Forgot the password, no email: the recovery code from sign-up is the proof.
  // Every failure is the same 401 (no hint which part was wrong). On success: new password, a NEW
  // code (the used one is dead), and every session gone: whoever had the old password is out.
  async resetPassword(
    username: string,
    recoveryCode: string,
    newPassword: string,
  ): Promise<{ recoveryCode: string }> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true, passwordHash: true, recoveryCodeHash: true },
    });
    const given = hashRecoveryCode(recoveryCode);
    if (
      !user?.passwordHash ||
      !user.recoveryCodeHash ||
      !given ||
      !sameHash(given, user.recoveryCodeHash)
    ) {
      throw new UnauthorizedException(WRONG_RESET);
    }

    const passwordHash = await hashPassword(newPassword);
    const newCode = generateRecoveryCode();
    await this.prisma.$transaction(async (tx) => {
      // "where the code hash is still the one we checked": the same code sent twice at once only
      // works once.
      const { count } = await tx.user.updateMany({
        where: { id: user.id, recoveryCodeHash: user.recoveryCodeHash },
        data: { passwordHash, recoveryCodeHash: hashRecoveryCode(newCode) },
      });
      if (count !== 1) throw new UnauthorizedException(WRONG_RESET);
      await tx.session.deleteMany({ where: { userId: user.id } });
    });
    return { recoveryCode: newCode };
  }

  // GM-57. Makes a new recovery code (the old one stops working). Needs the current password, so a
  // stolen access token alone cannot swap the code. Also how an older account gets its first code.
  async newRecoveryCode(
    userId: string,
    password: string,
  ): Promise<{ recoveryCode: string }> {
    await this.requirePassword(userId, password);
    const recoveryCode = generateRecoveryCode();
    await this.prisma.user.update({
      where: { id: userId },
      data: { recoveryCodeHash: hashRecoveryCode(recoveryCode) },
    });
    return { recoveryCode };
  }

  // GM-57. Keeps the caller's own session and ends all the others (a stolen session dies the
  // moment you change the password). The caller is found through the refresh cookie.
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    callerRefreshToken: string | undefined,
  ): Promise<void> {
    await this.requirePassword(userId, currentPassword, 'currentPassword');
    const passwordHash = await hashPassword(newPassword);
    let callerSessionId: string | undefined;
    if (callerRefreshToken) {
      const h = hashToken(callerRefreshToken);
      const own = await this.prisma.session.findFirst({
        where: {
          userId,
          OR: [{ tokenHash: h }, { previousTokenHash: h }],
        },
        select: { id: true },
      });
      callerSessionId = own?.id;
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      this.prisma.session.deleteMany({
        where: {
          userId,
          ...(callerSessionId ? { id: { not: callerSessionId } } : {}),
        },
      }),
    ]);
  }

  async changeUsername(userId: string, username: string): Promise<PublicUser> {
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data: { username },
        select: PUBLIC_USER,
      });
    } catch (e) {
      throw this.asUsernameTaken(e);
    }
  }

  // GM-57. Deletes the account and everything of it (profile, checklist, sessions: database
  // cascade). You confirm by typing your username; a password account also sends its password.
  async deleteAccount(
    userId: string,
    confirmUsername: string,
    password: string | undefined,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, passwordHash: true },
    });
    if (!user) throw new UnauthorizedException(NOT_LOGGED_IN);
    if (confirmUsername !== user.username) {
      throw fieldError('confirmUsername', 'That is not your username');
    }
    if (user.passwordHash) {
      if (!password || !(await verifyPassword(password, user.passwordHash))) {
        throw fieldError('password', 'Password is wrong');
      }
    }
    await this.prisma.user.delete({ where: { id: userId } });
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

  // GM-57. What the account page needs: can this account use a password, and does it have a
  // recovery code. Booleans only, the hashes never leave the server.
  async account(userId: string): Promise<AccountInfo> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ...PUBLIC_USER, passwordHash: true, recoveryCodeHash: true },
    });
    if (!user) throw new UnauthorizedException(NOT_LOGGED_IN);
    return {
      id: user.id,
      username: user.username,
      hasPassword: user.passwordHash !== null,
      hasRecoveryCode: user.recoveryCodeHash !== null,
    };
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
    recoveryCodeHash?: string;
    googleId?: string;
  }): Promise<PublicUser> {
    try {
      return await this.prisma.user.create({ data, select: PUBLIC_USER });
    } catch (e) {
      throw this.asUsernameTaken(e);
    }
  }

  // A unique-index violation becomes a 409 (any other error passes through unchanged).
  private asUsernameTaken(e: unknown): Error {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === 'P2002'
    ) {
      // Same shape as a validation error ({ fields }), so the form shows it under the username.
      return new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: ['This username is taken'],
        fields: { username: ['This username is taken'] },
      });
    }
    return e instanceof Error ? e : new Error(String(e));
  }

  // For the routes that ask "type your current password". A Google-only account has none.
  private async requirePassword(
    userId: string,
    password: string,
    field = 'password',
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user) throw new UnauthorizedException(NOT_LOGGED_IN);
    if (!user.passwordHash) {
      throw new BadRequestException(
        'This account signs in with Google and has no password',
      );
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw fieldError(field, 'Password is wrong');
    }
  }
}
