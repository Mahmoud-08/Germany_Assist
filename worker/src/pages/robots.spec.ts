import { describe, expect, it, vi } from 'vitest';
import { createRobotsChecker } from './robots.js';

const reply = (status: number, body = '') =>
  vi.fn(() => Promise.resolve(new Response(body, { status })));

describe('createRobotsChecker', () => {
  it('obeys Disallow rules', async () => {
    const robots = createRobotsChecker(
      reply(200, 'User-agent: *\nDisallow: /private/'),
    );
    expect(await robots.isAllowed('https://x.de/private/a')).toBe(false);
    expect(await robots.isAllowed('https://x.de/open/a')).toBe(true);
  });

  it('allows everything when there is no robots.txt', async () => {
    const robots = createRobotsChecker(reply(404));
    expect(await robots.isAllowed('https://x.de/a')).toBe(true);
  });

  it('reads robots.txt once per website', async () => {
    const fetchImpl = reply(200, 'User-agent: *\nDisallow:');
    const robots = createRobotsChecker(fetchImpl);
    await robots.isAllowed('https://x.de/a');
    await robots.isAllowed('https://x.de/b');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses to guess on a server error, and asks again next time', async () => {
    const fetchImpl = reply(503);
    const robots = createRobotsChecker(fetchImpl);
    await expect(robots.isAllowed('https://x.de/a')).rejects.toThrow(/503/);
    await expect(robots.isAllowed('https://x.de/a')).rejects.toThrow(/503/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
