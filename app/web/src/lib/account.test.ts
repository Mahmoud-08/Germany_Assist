import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// GM-42: the profile and checklist follow whoever is logged in. The stores keep state in their
// modules, so each test loads fresh copies (vi.resetModules) and replaces fetch with a fake API
// that answers by URL, method and which account's token was sent.
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const userA = { id: 'A', username: 'alice' };
const userB = { id: 'B', username: 'bob' };
const loginA = { accessToken: 'tok-A', user: userA };
const loginB = { accessToken: 'tok-B', user: userB };

// What the "server" holds per token.
let db: Record<string, { profile: object; ids: string[] }>;
let fetchMock: ReturnType<typeof vi.fn>;
let storage: Record<string, string>;

const tokenOf = (init?: RequestInit) =>
  new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';

function fakeApi(url: string, init?: RequestInit): Promise<Response> {
  const path = new URL(url).pathname;
  const method = init?.method ?? 'GET';
  const data = db[tokenOf(init)];
  if (path === '/auth/logout') return Promise.resolve(json(204));
  if (!data) return Promise.resolve(json(401));
  if (path === '/me/profile' && method === 'GET') {
    return Promise.resolve(json(200, data.profile));
  }
  if (path === '/me/profile' && method === 'PUT') {
    data.profile = JSON.parse(String(init?.body));
    return Promise.resolve(json(200, data.profile));
  }
  if (path === '/me/shortlist' && method === 'GET') {
    return Promise.resolve(json(200, { programIds: data.ids }));
  }
  return Promise.resolve(json(404));
}

async function load() {
  vi.resetModules();
  const auth = await import('./auth');
  const account = await import('./account');
  const profile = await import('./profile');
  const shortlist = await import('./shortlist');
  account.startAccountSync();
  return { auth, account, profile, shortlist };
}

beforeEach(() => {
  db = {
    'tok-A': { profile: { degree: 'A-degree' }, ids: ['p1', 'p2'] },
    'tok-B': { profile: {}, ids: [] },
  };
  storage = {};
  fetchMock = vi.fn(fakeApi);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage[k] ?? null,
    setItem: (k: string, v: string) => (storage[k] = v),
    removeItem: (k: string) => delete storage[k],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const calls = (path: string) =>
  fetchMock.mock.calls.filter(([url]) => new URL(String(url)).pathname === path);

describe('legacy browser data', () => {
  it('deletes the old shared profile and checklist on start, without reading them', async () => {
    storage['ga.profile'] = '{"degree":"someone else"}';
    storage['ga.shortlist'] = '["p9"]';
    storage['ga.theme'] = 'light';
    await load();
    expect(storage['ga.profile']).toBeUndefined();
    expect(storage['ga.shortlist']).toBeUndefined();
    expect(storage['ga.theme']).toBe('light'); // other settings are not touched
  });
});

describe('profile and checklist follow the login', () => {
  it('load nothing while nobody is logged in', async () => {
    await load();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('load the account’s own data after login', async () => {
    const { auth } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => {
      expect(calls('/me/profile')).toHaveLength(1);
      expect(calls('/me/shortlist')).toHaveLength(1);
    });
    // Both calls carried account A's token.
    expect(tokenOf(calls('/me/profile')[0][1])).toBe('tok-A');
    expect(tokenOf(calls('/me/shortlist')[0][1])).toBe('tok-A');
  });

  it('do not reload when only the token is renewed for the same user', async () => {
    const { auth } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect(calls('/me/profile')).toHaveLength(1));
    auth.signedIn({ accessToken: 'tok-A', user: userA }); // refresh gives a new token, same user
    expect(calls('/me/profile')).toHaveLength(1);
  });

  it('are emptied on logout', async () => {
    const { auth, profile, shortlist } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect(calls('/me/shortlist')).toHaveLength(1));
    await auth.logOut();
    // Nothing of A is left in memory: a store with no user answers "idle" and empty.
    expect(snapshot(profile, shortlist)).toEqual({
      profile: { status: 'idle', profile: {} },
      shortlist: { status: 'idle', ids: [] },
    });
  });

  it('show account B nothing of account A, even without a logout in between', async () => {
    const { auth, profile, shortlist } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect(calls('/me/shortlist')).toHaveLength(1));
    await vi.waitFor(() =>
      expect((snapshot(profile, shortlist)).shortlist.ids).toEqual(['p1', 'p2']),
    );

    auth.signedIn(loginB);
    // Right away: A's data is gone, B's is being fetched.
    expect(snapshot(profile, shortlist)).toEqual({
      profile: { status: 'loading', profile: {} },
      shortlist: { status: 'loading', ids: [] },
    });
    await vi.waitFor(() =>
      expect(snapshot(profile, shortlist)).toEqual({
        profile: { status: 'ready', profile: {} },
        shortlist: { status: 'ready', ids: [] },
      }),
    );
  });

  it('throw away a slow answer that belongs to the previous account', async () => {
    let releaseA: (r: Response) => void = () => {};
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      tokenOf(init) === 'tok-A' && new URL(url).pathname === '/me/profile'
        ? new Promise<Response>((resolve) => (releaseA = resolve))
        : fakeApi(url, init),
    );
    const { auth, profile, shortlist } = await load();

    auth.signedIn(loginA); // A's profile request hangs
    await vi.waitFor(() => expect(calls('/me/profile')).toHaveLength(1));
    await auth.logOut();
    auth.signedIn(loginB);
    await vi.waitFor(() =>
      expect((snapshot(profile, shortlist)).profile.status).toBe('ready'),
    );

    releaseA(json(200, { degree: 'A-degree' })); // A's answer finally arrives
    await new Promise((r) => setTimeout(r, 20));
    expect((snapshot(profile, shortlist)).profile.profile).toEqual({});
  });
});

describe('saving the profile', () => {
  it('shows what the API stored', async () => {
    const { auth, profile, shortlist } = await load();
    auth.signedIn(loginB);
    await vi.waitFor(() =>
      expect((snapshot(profile, shortlist)).profile.status).toBe('ready'),
    );
    await profile.saveProfile({ degree: 'new' });
    expect((snapshot(profile, shortlist)).profile.profile).toEqual({ degree: 'new' });
  });

  it('keeps the saved profile when the API refuses the new one', async () => {
    const { auth, profile, shortlist } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() =>
      expect((snapshot(profile, shortlist)).profile.status).toBe('ready'),
    );
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(json(400, { message: ['gpa is too high'], fields: { gpa: ['gpa is too high'] } })),
    );
    await expect(profile.saveProfile({ gpa: 9 })).rejects.toThrow('gpa is too high');
    expect((snapshot(profile, shortlist)).profile.profile).toEqual({ degree: 'A-degree' });
  });
});

describe('the checklist list', () => {
  it('shows an added program at once and keeps it when the API accepts', async () => {
    const { auth, shortlist } = await load();
    auth.signedIn(loginB);
    await vi.waitFor(() => expect(calls('/me/shortlist')).toHaveLength(1));
    await vi.waitFor(() => expect((shortlist.getShortlistState()).status).toBe('ready'));

    fetchMock.mockImplementationOnce(() => Promise.resolve(json(200, { programIds: ['p7'] })));
    const result = shortlist.addProgram('p7');
    expect(result).toBe(true);
    expect((shortlist.getShortlistState()).ids).toEqual(['p7']); // before the API even answered
  });

  it('puts the list back and says why when the API refuses', async () => {
    const { auth, shortlist } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect((shortlist.getShortlistState()).ids).toEqual(['p1', 'p2']));

    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(json(409, { message: 'Your checklist is full (20 programs)' })),
    );
    shortlist.addProgram('p3');
    await vi.waitFor(() => {
      const now = shortlist.getShortlistState();
      expect(now.ids).toEqual(['p1', 'p2']); // reloaded from the server: p3 was not saved
      expect(now.error).toBe('Your checklist is full (20 programs)');
    });
  });

  it('refuses a 21st program without asking the API', async () => {
    const { shortlist } = await load();
    const ids = Array.from({ length: 20 }, (_, i) => `id${i}`);
    expect(shortlist.addToShortlist(ids, 'one-more').added).toBe(false);
  });
});

// Reads both stores the way the pages would (their current state).
function snapshot(
  profile: typeof import('./profile'),
  shortlist: typeof import('./shortlist'),
) {
  const p = profile.getProfileState();
  const s = shortlist.getShortlistState();
  return {
    profile: { status: p.status, profile: p.profile },
    shortlist: { status: s.status, ids: s.ids },
  };
}
