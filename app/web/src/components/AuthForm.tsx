import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, useLocation } from 'react-router';
import { login, register, ValidationError } from '../api/client';
import { nextPath, signedIn, useAuth } from '../lib/auth';
import { GoogleButton } from './GoogleButton';

// The form on /login and /register (GM-41): username, password, and Google below an "or".
// The API does the real checks; the input limits here only save a round trip.
// A 400 or 409 comes back as a ValidationError with { fields }, shown under the matching input.
export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const auth = useAuth();
  const location = useLocation();
  // After logging in you go back to the page you came from. After registering you always go to
  // the profile: a new account is empty, and that is where you enter your data (GM-42).
  const next = mode === 'register' ? '/profile' : nextPath(location.state);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Set (before signedIn runs) when this very form just created the account. The recovery code is
  // in this one answer only, so the redirect below must carry it to the "save your code" page.
  const [newCode, setNewCode] = useState<string | null>(null);

  // Logged in: go on to the page the user came from. This is also what happens right after a
  // successful submit (signedIn() changes the status, React re-renders, this line redirects).
  if (auth.status === 'in') {
    return newCode ? (
      <Navigate to="/recovery-code" replace state={{ recoveryCode: newCode, next }} />
    ) : (
      <Navigate to={next} replace />
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      if (mode === 'login') {
        signedIn(await login(username, password)); // the redirect above takes it from here
      } else {
        const result = await register(username, password);
        // flushSync = draw with the code NOW. Otherwise signedIn could re-render first, without
        // the code, and the redirect would go to the profile and lose it for good.
        flushSync(() => setNewCode(result.recoveryCode));
        signedIn(result);
      }
    } catch (e) {
      if (e instanceof ValidationError) setFields(e.fields);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const isRegister = mode === 'register';
  return (
    <div className="section">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          id="username"
          label="Username"
          hint={isRegister ? '3 to 30 characters: letters, digits and _' : undefined}
          errors={fields.username}
        >
          <input
            id="username"
            name="username"
            required
            maxLength={30}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            aria-invalid={fields.username ? true : undefined}
            aria-describedby={fields.username ? 'username-error' : undefined}
          />
        </Field>
        <Field
          id="password"
          label="Password"
          hint={isRegister ? 'At least 8 characters' : undefined}
          errors={fields.password}
        >
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={isRegister ? 8 : undefined}
            maxLength={128}
            // Tells password managers to offer a saved password (login) or suggest a new one.
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={fields.password ? true : undefined}
            aria-describedby={fields.password ? 'password-error' : undefined}
          />
        </Field>

        {error && (
          <div role="alert" className="error">
            <p>{error}</p>
          </div>
        )}

        {!isRegister && (
          <p className="card-meta">
            <Link to="/forgot-password">Forgot your password?</Link>
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={busy}>
            {isRegister
              ? busy
                ? 'Creating account…'
                : 'Create account'
              : busy
                ? 'Logging in…'
                : 'Log in'}
          </button>
        </div>
      </form>

      {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
        <>
          <p className="card-meta">or</p>
          <GoogleButton next={next} />
        </>
      )}

      <p className="card-meta">
        {isRegister ? (
          <>
            Already have an account?{' '}
            <Link to="/login" state={location.state}>
              Log in
            </Link>
          </>
        ) : (
          <>
            New here?{' '}
            <Link to="/register" state={location.state}>
              Create an account
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

// A label, its input, an optional hint, and the API's messages for that field.
export function Field({
  id,
  label,
  hint,
  errors,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  errors?: string[];
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-body text-label-sm text-on-surface-variant">
        {label}
        {hint && <span className="hint"> · {hint}</span>}
      </label>
      {children}
      {errors && (
        <p id={`${id}-error`} className="text-body-sm text-error">
          {errors.join(', ')}
        </p>
      )}
    </div>
  );
}
