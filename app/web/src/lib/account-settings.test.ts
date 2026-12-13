import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// GM-57: the account-settings calls (/auth/change-password, delete-account, ...). They go through
// authFetch (token added, one refresh on a 401). Fresh module copies per test, fetch faked.
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

let fetchMock: ReturnType<typeof vi.fn>;

async function load() {
  vi.resetModules();
  const auth = await import('./auth');
  const api = await import('../api/account');
  const client = await import('../api/client');
  auth.signedIn({ accessToken: 'A1', user: { id: 'u1', username: 'mahmoud' } });
  return { auth, api, client };
}

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { path: new URL(url).pathname, init, body: JSON.parse(String(init.body ?? 'null')) };
};

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('account settings calls', () => {
  it('a wrong current password is a field error, not a logout', async () => {
    const { auth, api, client } = await load();
    fetchMock.mockResolvedValueOnce(
      json(400, {
        message: ['Password is wrong'],
        fields: { currentPassword: ['Password is wrong'] },
      }),
    );

    const error = await api.changePassword('nope', 'a new password').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(client.ValidationError);
    expect((error as InstanceType<typeof client.ValidationError>).fields).toEqual({
      currentPassword: ['Password is wrong'],
    });
    const { path, init, body } = lastCall();
    expect(path).toBe('/auth/change-password');
    expect(body).toEqual({ currentPassword: 'nope', newPassword: 'a new password' });
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer A1');
    // A 400 never starts the "refresh and retry" that a 401 does: one call, still logged in.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.getAuth().status).toBe('in');
  });

  it('deleteAccount sends only the typed username for a Google account', async () => {
    const { api } = await load();
    fetchMock.mockResolvedValueOnce(json(204));

    await expect(api.deleteAccount('mahmoud')).resolves.toBeUndefined();
    const { path, body } = lastCall();
    expect(path).toBe('/auth/delete-account');
    expect(body).toEqual({ confirmUsername: 'mahmoud' }); // no password key at all
  });

  it('newRecoveryCode returns the code from the answer', async () => {
    const { api } = await load();
    fetchMock.mockResolvedValueOnce(json(200, { recoveryCode: 'ABCD-EFGH-JKMN-PQRS' }));
    await expect(api.newRecoveryCode('pw')).resolves.toEqual({
      recoveryCode: 'ABCD-EFGH-JKMN-PQRS',
    });
    expect(lastCall().path).toBe('/auth/recovery-code');
  });

  it('resetPassword needs no login and sends the code as typed', async () => {
    vi.resetModules();
    const client = await import('../api/client');
    fetchMock.mockResolvedValueOnce(json(200, { recoveryCode: 'NEW0-CODE-0000-1111' }));
    await expect(client.resetPassword('mahmoud', 'abcd efgh', 'new password')).resolves.toEqual({
      recoveryCode: 'NEW0-CODE-0000-1111',
    });
    const { path, init, body } = lastCall();
    expect(path).toBe('/auth/reset-password');
    expect(body).toEqual({
      username: 'mahmoud',
      recoveryCode: 'abcd efgh',
      newPassword: 'new password',
    });
    expect(init.credentials).toBe('include');
  });
});
