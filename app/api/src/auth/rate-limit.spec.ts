/* eslint-disable @typescript-eslint/unbound-method -- guards receive the bare method, that is the point */
import { ExecutionContext } from '@nestjs/common';
import {
  buildThrottlers,
  DEFAULT_LIMITS,
  RateLimit,
  RateLimits,
} from './rate-limit';

class Fake {
  @RateLimit('login') login() {}
  @RateLimit('register') register() {}
  other() {}
}
// The method itself, as Nest would hand it to a guard (no `this` is used, so unbound is fine).

const handlers = {
  login: Fake.prototype.login,
  register: Fake.prototype.register,
  other: Fake.prototype.other,
};
const ctx = (handler: () => void) =>
  ({ getHandler: () => handler }) as unknown as ExecutionContext;

describe('rate limits (GM-57)', () => {
  const throttlers = buildThrottlers(DEFAULT_LIMITS);
  const byName = (n: string) => throttlers.find((t) => t.name === n)!;

  it('uses the limits it is given', () => {
    const limits: RateLimits = { ...DEFAULT_LIMITS, loginPerUser: 3 };
    expect(buildThrottlers(limits)[0].limit).toBe(3);
  });

  it('only counts the routes of its own group', async () => {
    const skip = async (name: string, h: () => void) =>
      await byName(name).skipIf!(ctx(h));
    expect(await skip('login-user', handlers.login)).toBe(false); // counts logins
    expect(await skip('login-user', handlers.register)).toBe(true);
    expect(await skip('login-user', handlers.other)).toBe(true); // an untagged route is never throttled
    expect(await skip('register-ip', handlers.register)).toBe(false);
  });

  it('tracks by normalised username, and treats a missing one as one shared bucket', async () => {
    const track = byName('login-user').getTracker!;
    const c = ctx(() => {});
    expect(await track({ body: { username: ' Alice ' } }, c)).toBe(
      'user:alice',
    );
    expect(await track({ body: { username: 'alice' } }, c)).toBe('user:alice');
    expect(await track({ body: {} }, c)).toBe('user:?');
    expect(await track({ body: { username: { $ne: 1 } } }, c)).toBe('user:?');
    expect(await byName('login-ip').getTracker!({ ip: '1.2.3.4' }, c)).toBe(
      'ip:1.2.3.4',
    );
  });

  it('shares one counter per group across routes (the key ignores which route it was)', () => {
    const key = byName('sensitive-account').generateKey!;
    const a = key(ctx(handlers.login), 'account:42', 'sensitive-account');
    const b = key(ctx(handlers.register), 'account:42', 'sensitive-account');
    expect(a).toBe(b);
    expect(a).not.toBe(
      key(ctx(handlers.login), 'account:43', 'sensitive-account'),
    );
    expect(a).not.toBe(key(ctx(handlers.login), 'account:42', 'login-user'));
  });
});
