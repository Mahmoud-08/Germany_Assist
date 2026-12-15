import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// GM-43: ticked steps follow whoever is logged in. Same method as account.test.ts: the store keeps
// its state in the module, so each test loads fresh copies, and fetch is replaced by a fake API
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

let db: Record<string, string[]>; // token -> ticked step keys
let fetchMock: ReturnType<typeof vi.fn>;

const tokenOf = (init?: RequestInit) =>
  new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';

function fakeApi(url: string, init?: RequestInit): Promise<Response> {
  const path = new URL(url).pathname;
  const method = init?.method ?? 'GET';
  const keys = db[tokenOf(init)];
  if (path === '/auth/logout') return Promise.resolve(json(204));
  if (!keys) return Promise.resolve(json(401));
  if (path === '/me/progress' && method === 'GET') {
    return Promise.resolve(json(200, { stepKeys: keys }));
  }
  const one = path.match(/^\/me\/progress\/(.+)$/);
  if (one && method === 'PUT') {
    if (!keys.includes(one[1])) keys.push(one[1]);
    return Promise.resolve(json(200, { stepKeys: keys }));
  }
  if (one && method === 'DELETE') {
    db[tokenOf(init)] = keys.filter((k) => k !== one[1]);
    return Promise.resolve(json(200, { stepKeys: db[tokenOf(init)] }));
  }
  // The account sync also loads the profile and the checklist: any answer will do here.
  if (path === '/me/profile') return Promise.resolve(json(200, {}));
  if (path === '/me/shortlist') return Promise.resolve(json(200, { programIds: [] }));
  return Promise.resolve(json(404));
}

async function load() {
  vi.resetModules();
  const auth = await import('./auth');
  const account = await import('./account');
  const progress = await import('./progress');
  account.startAccountSync();
  return { auth, progress };
}

beforeEach(() => {
  db = { 'tok-A': ['a1', 'a2'], 'tok-B': [] };
  fetchMock = vi.fn(fakeApi);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const calls = (path: string, method?: string) =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      new URL(String(url)).pathname === path &&
      (method === undefined || ((init as RequestInit)?.method ?? 'GET') === method),
  );

describe('tick and untick', () => {
  it('ticking a ticked step and unticking a missing one change nothing', async () => {
    const { progress } = await load();
    expect(progress.tick(['a'], 'a')).toEqual(['a']);
    expect(progress.untick(['a'], 'b')).toEqual(['a']);
    expect(progress.tick(['a'], 'b')).toEqual(['a', 'b']);
  });
});

describe('ticked steps follow the login', () => {
  it('loads nothing while nobody is logged in', async () => {
    await load();
    expect(calls('/me/progress')).toHaveLength(0);
  });

  it('loads the account’s own ticks after login', async () => {
    const { auth, progress } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect(progress.getProgressState().status).toBe('ready'));
    expect(progress.getProgressState().keys).toEqual(['a1', 'a2']);
    expect(tokenOf(calls('/me/progress')[0][1])).toBe('tok-A');
  });

  it('is emptied on logout', async () => {
    const { auth, progress } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect(progress.getProgressState().status).toBe('ready'));
    await auth.logOut();
    expect(progress.getProgressState()).toEqual({ status: 'idle', keys: [], error: null });
  });

  it('shows account B nothing of account A, even without a logout in between', async () => {
    const { auth, progress } = await load();
    auth.signedIn(loginA);
    await vi.waitFor(() => expect(progress.getProgressState().keys).toEqual(['a1', 'a2']));
    auth.signedIn(loginB);
    expect(progress.getProgressState()).toMatchObject({ status: 'loading', keys: [] });
    await vi.waitFor(() => expect(progress.getProgressState().status).toBe('ready'));
    expect(progress.getProgressState().keys).toEqual([]);
  });

  it('throws away a slow answer that belongs to the previous account', async () => {
    let releaseA: (r: Response) => void = () => {};
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      tokenOf(init) === 'tok-A' && new URL(url).pathname === '/me/progress'
        ? new Promise<Response>((resolve) => (releaseA = resolve))
        : fakeApi(url, init),
    );
    const { auth, progress } = await load();
    auth.signedIn(loginA); // A's request hangs
    await vi.waitFor(() => expect(calls('/me/progress')).toHaveLength(1));
    await auth.logOut();
    auth.signedIn(loginB);
    await vi.waitFor(() => expect(progress.getProgressState().status).toBe('ready'));
    releaseA(json(200, { stepKeys: ['a1', 'a2'] })); // A's answer finally arrives
    await new Promise((r) => setTimeout(r, 20));
    expect(progress.getProgressState().keys).toEqual([]);
  });
});

describe('ticking a step', () => {
  async function ready() {
    const loaded = await load();
    loaded.auth.signedIn(loginB);
    await vi.waitFor(() =>
      expect(loaded.progress.getProgressState().status).toBe('ready'),
    );
    return loaded;
  }

  it('shows the tick at once and sends it with the account’s token', async () => {
    const { progress } = await ready();
    progress.markDone('s1');
    expect(progress.getProgressState().keys).toEqual(['s1']); // before the answer
    await vi.waitFor(() => expect(calls('/me/progress/s1', 'PUT')).toHaveLength(1));
    expect(tokenOf(calls('/me/progress/s1', 'PUT')[0][1])).toBe('tok-B');
    expect(db['tok-B']).toEqual(['s1']);
  });

  it('un-ticks and sends a DELETE', async () => {
    const { progress } = await ready();
    progress.markDone('s1');
    await vi.waitFor(() => expect(db['tok-B']).toEqual(['s1']));
    progress.markNotDone('s1');
    expect(progress.getProgressState().keys).toEqual([]);
    await vi.waitFor(() => expect(db['tok-B']).toEqual([]));
  });

  it('puts the list back and shows the message when the API refuses', async () => {
    const { progress } = await ready();
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(json(404, { message: 'Step not found' })),
    );
    progress.markDone('ghost');
    await vi.waitFor(() =>
      expect(progress.getProgressState().error).toBe('Step not found'),
    );
    await vi.waitFor(() => expect(progress.getProgressState().status).toBe('ready'));
    expect(progress.getProgressState().keys).toEqual([]);
    expect(progress.getProgressState().error).toBe('Step not found'); // the reload keeps the message
  });
});
