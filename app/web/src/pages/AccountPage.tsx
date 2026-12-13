import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  changePassword,
  changeUsername,
  deleteAccount,
  getAccount,
  logoutEverywhere,
  newRecoveryCode,
  type AccountInfo,
} from '../api/account';
import { ValidationError } from '../api/client';
import { Field } from '../components/AuthForm';
import { RecoveryCodeBox } from '../components/RecoveryCodeBox';
import { PageHeader } from '../components/ui/PageHeader';
import { signedOut, updateUser } from '../lib/auth';

// Account settings (GM-57), behind RequireAuth. Everything here is a call to a /auth route; the
// API does the real checks (and asks for the current password where it matters).
export function AccountPage() {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getAccount(controller.signal)
      .then(setAccount)
      .catch((e) => {
        if (!controller.signal.aborted) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader eyebrow="Account" title="Your account">
        <p className="card-meta">
          See <Link to="/privacy">what we store</Link>.
        </p>
      </PageHeader>

      {loadError && (
        <div role="alert" className="error">
          <p>{loadError}</p>
        </div>
      )}
      {!account && !loadError && <p className="card-meta">Loading…</p>}
      {account && (
        <>
          <UsernameSection
            account={account}
            onChanged={(username) => setAccount({ ...account, username })}
          />
          <PasswordSection account={account} />
          <RecoverySection
            account={account}
            onCreated={() => setAccount({ ...account, hasRecoveryCode: true })}
          />
          <SessionsSection />
          <DeleteSection account={account} />
        </>
      )}
    </main>
  );
}

// What every form here needs: busy flag, per-field messages, a general error, and a runner that
// fills them in. run() returns true when the action worked.
function useAction() {
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await action();
      return true;
    } catch (e) {
      if (e instanceof ValidationError) setFields(e.fields);
      else setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, fields, error, run };
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Problem({ error }: { error: string | null }) {
  return error ? (
    <div role="alert" className="error">
      <p>{error}</p>
    </div>
  ) : null;
}

function UsernameSection({
  account,
  onChanged,
}: {
  account: AccountInfo;
  onChanged: (username: string) => void;
}) {
  const [username, setUsername] = useState(account.username);
  const [done, setDone] = useState(false);
  const { busy, fields, error, run } = useAction();

  async function submit() {
    setDone(false);
    const ok = await run(async () => {
      const user = await changeUsername(username);
      updateUser(user); // the header shows the new name at once
      onChanged(user.username);
      setUsername(user.username);
    });
    setDone(ok);
  }

  return (
    <Card title="Username">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          id="new-username"
          label="Username"
          hint="3 to 30 characters: letters, digits and _"
          errors={fields.username}
        >
          <input
            id="new-username"
            required
            maxLength={30}
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
        <Problem error={error} />
        {done && <p role="status">Username changed.</p>}
        <div className="form-actions">
          <button type="submit" disabled={busy || username.trim() === ''}>
            {busy ? 'Saving…' : 'Change username'}
          </button>
        </div>
      </form>
    </Card>
  );
}

function PasswordSection({ account }: { account: AccountInfo }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [done, setDone] = useState(false);
  const { busy, fields, error, run } = useAction();

  if (!account.hasPassword) {
    return (
      <Card title="Password">
        <p className="card-meta">You sign in with Google, so there is no password to change.</p>
      </Card>
    );
  }

  async function submit() {
    setDone(false);
    const ok = await run(() => changePassword(current, next));
    if (ok) {
      setCurrent('');
      setNext('');
    }
    setDone(ok);
  }

  return (
    <Card title="Change password">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field id="current-password" label="Current password" errors={fields.currentPassword}>
          <input
            id="current-password"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>
        <Field
          id="next-password"
          label="New password"
          hint="At least 8 characters"
          errors={fields.newPassword}
        >
          <input
            id="next-password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </Field>
        <Problem error={error} />
        {done && <p role="status">Password changed. You were logged out on your other devices.</p>}
        <div className="form-actions">
          <button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Change password'}
          </button>
        </div>
      </form>
    </Card>
  );
}

function RecoverySection({ account, onCreated }: { account: AccountInfo; onCreated: () => void }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const { busy, fields, error, run } = useAction();

  if (!account.hasPassword) return null; // Google accounts: Google is the way back in

  async function submit() {
    const ok = await run(async () => {
      const result = await newRecoveryCode(password);
      setCode(result.recoveryCode);
      onCreated();
    });
    if (ok) setPassword('');
  }

  return (
    <Card title="Recovery code">
      <p className="card-meta">
        {account.hasRecoveryCode
          ? 'If you forget your password, your recovery code is the only way back in. Lost it? Make a new one: the old one stops working.'
          : 'You don’t have a recovery code yet. Without one, a forgotten password can’t be reset. Make one now.'}
      </p>
      {code ? (
        <>
          <RecoveryCodeBox code={code} />
          <p className="card-meta">Save it now. It is shown only this once.</p>
        </>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field id="recovery-password" label="Your password" errors={fields.password}>
            <input
              id="recovery-password"
              type="password"
              required
              maxLength={128}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Problem error={error} />
          <div className="form-actions">
            <button type="submit" disabled={busy}>
              {busy ? 'Making…' : 'Make a new recovery code'}
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}

function SessionsSection() {
  const { busy, error, run } = useAction();

  return (
    <Card title="Log out everywhere">
      <p className="card-meta">
        Ends your login on every device, including this one. A device that already holds a
        short-lived token may stay in for up to 15 more minutes.
      </p>
      <Problem error={error} />
      <div className="form-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await logoutEverywhere();
              signedOut(); // RequireAuth sends you to the login page
            })
          }
        >
          {busy ? 'Logging out…' : 'Log out everywhere'}
        </button>
      </div>
    </Card>
  );
}

function DeleteSection({ account }: { account: AccountInfo }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const { busy, fields, error, run } = useAction();

  async function submit() {
    const ok = await run(() => deleteAccount(confirm, account.hasPassword ? password : undefined));
    if (ok) {
      signedOut(); // the stores empty themselves; nothing of this account stays in the browser
      navigate('/', { replace: true });
    }
  }

  return (
    <Card title="Delete account">
      <p className="card-meta">
        Deletes your account, your profile and your checklist for good. This can’t be undone.
      </p>
      {!open ? (
        <div className="form-actions">
          <button type="button" className="border-error text-error" onClick={() => setOpen(true)}>
            Delete my account…
          </button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field
            id="confirm-username"
            label={`Type your username (${account.username}) to confirm`}
            errors={fields.confirmUsername}
          >
            <input
              id="confirm-username"
              required
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          {account.hasPassword && (
            <Field id="delete-password" label="Your password" errors={fields.password}>
              <input
                id="delete-password"
                type="password"
                required
                maxLength={128}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          )}
          <Problem error={error} />
          <div className="form-actions">
            <button type="submit" className="border-error text-error" disabled={busy}>
              {busy ? 'Deleting…' : 'Delete my account for good'}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
