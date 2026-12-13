import { ExecutionContext, SetMetadata } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ThrottlerOptions } from '@nestjs/throttler';
import { normalizeUsername } from './dto/username';

// GM-57. Brute-force protection for the routes where someone can guess a secret. Built on
// @nestjs/throttler, which counts requests per "tracker" (a string) inside a time window and
// answers 429 over the limit. Counters live in memory: fine for one server, reset on restart (see
// decisions; move to Redis or the database when we run more than one instance).
//
// Every route says which GROUP it belongs to, with @RateLimit('login'). A throttler only counts
// the routes of its own group, so refresh, me, the data routes and the rest are never throttled.
export type RateGroup = 'login' | 'register' | 'reset' | 'sensitive';
const GROUP_KEY = 'rate-limit-group';
export const RateLimit = (group: RateGroup) => SetMetadata(GROUP_KEY, group);

export interface RateLimits {
  loginPerUser: number; // per username, 15 minutes
  loginPerIp: number; // per IP address, 1 minute
  registerPerIp: number; // per IP address, 1 hour
  resetPerUser: number; // per username, 1 hour
  resetPerIp: number; // per IP address, 1 hour
  sensitivePerUser: number; // per logged-in account, 1 hour: routes that check your password
}

export const DEFAULT_LIMITS: RateLimits = {
  loginPerUser: 10,
  loginPerIp: 20,
  registerPerIp: 5,
  resetPerUser: 5,
  resetPerIp: 5,
  sensitivePerUser: 10,
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// The throttler tracks by the body's username, trimmed and lowercased exactly like the DTOs do. A
// name that does not exist is counted just the same as one that does, so a 429 can never tell a
// stranger which usernames are real. Not a string (missing, an object): one shared bucket "?".
const usernameTracker = (req: Record<string, unknown>) => {
  const body = req.body as { username?: unknown } | undefined;
  const name = normalizeUsername(body?.username);
  return Promise.resolve(`user:${typeof name === 'string' ? name : '?'}`);
};

// For the routes behind AuthGuard that ask for your current password (change password, new recovery
// code, delete account): somebody holding a stolen 15-minute access token must not be able to
// guess the password through them. Needs AuthGuard BEFORE ThrottlerGuard so req.user exists.
const accountTracker = (req: Record<string, unknown>) =>
  Promise.resolve(`account:${(req.user as { id?: string } | undefined)?.id}`);

// req.ip is the real client address only when Express was told how many proxies sit in front
// (TRUST_PROXY in app.setup.ts). Without a proxy it is the socket address.
const ipTracker = (req: Record<string, unknown>) =>
  Promise.resolve(`ip:${String(req.ip)}`);

// By default the throttler counts per ROUTE as well (its key contains the handler's name), so the
// three password-checking routes would each get their own budget: 3x the guesses. One counter per
// throttler and tracker instead: all routes of a group share it.
const sharedKey = (_context: ExecutionContext, tracker: string, name: string) =>
  createHash('sha256').update(`${name}|${tracker}`).digest('hex');

export function buildThrottlers(limits: RateLimits): ThrottlerOptions[] {
  const only =
    (group: RateGroup) =>
    (context: ExecutionContext): boolean =>
      Reflect.getMetadata(GROUP_KEY, context.getHandler()) !== group; // skip = not my group
  return [
    {
      name: 'login-user',
      limit: limits.loginPerUser,
      ttl: 15 * MINUTE,
      getTracker: usernameTracker,
      generateKey: sharedKey,
      skipIf: only('login'),
    },
    {
      name: 'login-ip',
      limit: limits.loginPerIp,
      ttl: MINUTE,
      getTracker: ipTracker,
      generateKey: sharedKey,
      skipIf: only('login'),
    },
    {
      name: 'register-ip',
      limit: limits.registerPerIp,
      ttl: HOUR,
      getTracker: ipTracker,
      generateKey: sharedKey,
      skipIf: only('register'),
    },
    {
      name: 'reset-user',
      limit: limits.resetPerUser,
      ttl: HOUR,
      getTracker: usernameTracker,
      generateKey: sharedKey,
      skipIf: only('reset'),
    },
    {
      name: 'reset-ip',
      limit: limits.resetPerIp,
      ttl: HOUR,
      getTracker: ipTracker,
      generateKey: sharedKey,
      skipIf: only('reset'),
    },
    {
      name: 'sensitive-account',
      limit: limits.sensitivePerUser,
      ttl: HOUR,
      getTracker: accountTracker,
      generateKey: sharedKey,
      skipIf: only('sensitive'),
    },
  ];
}
