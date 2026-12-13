import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The auth store keeps state in the module, so each test loads a fresh copy (vi.resetModules)
// and replaces fetch with a fake that answers by URL.
const USER = { id: 'u1', username: 'mahmoud' };
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

let fetchMock: ReturnType<typeof vi.fn>;

async function loadAuth() {
  vi.resetModules();
  return import('./auth');
}

const calls = (path: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path));

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('restoreSession', () => {
  it('starts as loading, then logs in from the refresh cookie', async () => {
    fetchMock.mockResolvedValue(json(200, { accessToken: 'A1', user: USER }));
    const auth = await loadAuth();
    expect(auth.getAuth()).toEqual({ status: 'loading' });

    expect(await auth.restoreSession()).toBe(true);
    expect(auth.getAuth()).toEqual({ status: 'in', user: USER, accessToken: 'A1' });
    // The cookie is only sent with credentials: 'include'.
    expect(calls('/auth/refresh')[0][1]).toMatchObject({ credentials: 'include' });
  });

  it('is logged out when the API says 401 (no or expired session)', async () => {
    fetchMock.mockResolvedValue(json(401, { message: 'Not logged in' }));
    const auth = await loadAuth();
    expect(await auth.restoreSession()).toBe(false);
    expect(auth.getAuth()).toEqual({ status: 'out' });
  });

  it('is logged out (not stuck on loading) when the API is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const auth = await loadAuth();
    expect(await auth.restoreSession()).toBe(false);
    expect(auth.getAuth()).toEqual({ status: 'out' });
  });

  it('sends one request when called twice at once (StrictMode)', async () => {
    fetchMock.mockResolvedValue(json(200, { accessToken: 'A1', user: USER }));
    const auth = await loadAuth();
    await Promise.all([auth.restoreSession(), auth.restoreSession()]);
    expect(calls('/auth/refresh')).toHaveLength(1);
  });
});

describe('authFetch', () => {
  it('adds the access token', async () => {
    const auth = await loadAuth();
    auth.signedIn({ accessToken: 'A1', user: USER });
    fetchMock.mockResolvedValue(json(200, {}));

    await auth.authFetch('/auth/me');
    const headers = new Headers(calls('/auth/me')[0][1].headers);
    expect(headers.get('Authorization')).toBe('Bearer A1');
  });

  it('refreshes once on a 401 and retries with the new token', async () => {
    const auth = await loadAuth();
    auth.signedIn({ accessToken: 'OLD', user: USER });
    fetchMock.mockImplementation((url: string, init: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        return Promise.resolve(json(200, { accessToken: 'NEW', user: USER }));
      }
      const token = new Headers(init.headers).get('Authorization');
      return Promise.resolve(token === 'Bearer NEW' ? json(200, USER) : json(401));
    });

    const res = await auth.authFetch('/auth/me');
    expect(res.status).toBe(200);
    expect(calls('/auth/me')).toHaveLength(2);
    expect(calls('/auth/refresh')).toHaveLength(1);
  });

  it('gives the 401 back (no loop) when the refresh fails too', async () => {
    const auth = await loadAuth();
    auth.signedIn({ accessToken: 'OLD', user: USER });
    fetchMock.mockResolvedValue(json(401));

    const res = await auth.authFetch('/auth/me');
    expect(res.status).toBe(401);
    expect(calls('/auth/me')).toHaveLength(1);
    expect(auth.getAuth()).toEqual({ status: 'out' });
  });
});

describe('nextPath', () => {
  it('goes back to a page on this site, else to /profile', async () => {
    const { nextPath } = await loadAuth();
    expect(nextPath({ from: '/programs/abc?x=1' })).toBe('/programs/abc?x=1');
    expect(nextPath(null)).toBe('/profile');
    expect(nextPath({ from: 42 })).toBe('/profile');
    // Never to another site.
    expect(nextPath({ from: '//evil.example' })).toBe('/profile');
    expect(nextPath({ from: 'https://evil.example' })).toBe('/profile');
  });
});

describe('logOut', () => {
  it('is logged out here even when the server cannot be reached', async () => {
    const auth = await loadAuth();
    auth.signedIn({ accessToken: 'A1', user: USER });
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(auth.logOut()).rejects.toThrow();
    expect(auth.getAuth()).toEqual({ status: 'out' });
  });
});

describe('signedOut and updateUser (GM-57)', () => {
  it('signedOut forgets the login without calling the API', async () => {
    const auth = await loadAuth();
    auth.signedIn({ accessToken: 'A1', user: USER });
    auth.signedOut();
    expect(auth.getAuth()).toEqual({ status: 'out' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('updateUser changes the name but keeps the same login token', async () => {
    const auth = await loadAuth();
    auth.signedIn({ accessToken: 'A1', user: USER });
    auth.updateUser({ id: 'u1', username: 'new_name' });
    expect(auth.getAuth()).toEqual({
      status: 'in',
      user: { id: 'u1', username: 'new_name' },
      accessToken: 'A1',
    });
  });

  it('updateUser does nothing when nobody is logged in', async () => {
    const auth = await loadAuth();
    auth.signedOut();
    auth.updateUser({ id: 'u1', username: 'ghost' });
    expect(auth.getAuth()).toEqual({ status: 'out' });
  });
});
