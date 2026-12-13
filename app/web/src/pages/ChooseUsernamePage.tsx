import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { completeGoogleSignup, ValidationError } from '../api/client';
import { Field } from '../components/AuthForm';
import { PageHeader } from '../components/ui/PageHeader';
import { signedIn, useAuth } from '../lib/auth';

// Step 2 of a first Google sign-in (GM-41). Google proved who you are; the API sent a 10-minute
// signup ticket instead of creating an account, and the account is created here with the username.
// The ticket comes in router state: it is gone after a reload, and then we send you back to start.
export function ChooseUsernamePage() {
  const auth = useAuth();
  const location = useLocation();
  const state = location.state as { signupTicket?: unknown } | null;
  const ticket = typeof state?.signupTicket === 'string' ? state.signupTicket : null;
  // A new account always starts on the profile page (GM-42).
  const next = '/profile';

  const [username, setUsername] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (auth.status === 'in') return <Navigate to={next} replace />;

  async function submit(signupTicket: string) {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      signedIn(await completeGoogleSignup(signupTicket, username));
    } catch (e) {
      if (e instanceof ValidationError) setFields(e.fields);
      else setError(e instanceof Error ? e.message : String(e)); // e.g. the ticket expired
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader eyebrow="Account · last step" title="Choose a username">
        <p className="card-meta">
          This is the name you'll see in the app. Your Google email is not stored.
        </p>
      </PageHeader>

      {!ticket ? (
        <div role="alert" className="error">
          <p>This sign-up has expired or was opened directly.</p>
          <Link to="/login">Start again</Link>
        </div>
      ) : (
        <form
          className="section"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(ticket);
          }}
        >
          <Field
            id="username"
            label="Username"
            hint="3 to 30 characters: letters, digits and _"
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
          {error && (
            <div role="alert" className="error">
              <p>{error}</p>
              <Link to="/login">Start again</Link>
            </div>
          )}
          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
