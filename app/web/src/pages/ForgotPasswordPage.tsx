import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { resetPassword, ValidationError } from '../api/client';
import { Field } from '../components/AuthForm';
import { PageHeader } from '../components/ui/PageHeader';
import { useAuth } from '../lib/auth';

// "Forgot your password?" (GM-57). No email, so the proof is the recovery code from sign-up.
// Success does NOT log you in: you get a NEW recovery code (the used one is dead), then log in with
// the new password. Every wrong answer is the same message on purpose: it never says whether the
// username exists.
export function ForgotPasswordPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (auth.status === 'in') return <Navigate to="/account" replace />;

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const result = await resetPassword(username, recoveryCode, newPassword);
      navigate('/recovery-code', {
        replace: true,
        state: {
          recoveryCode: result.recoveryCode,
          next: '/login',
          reason: 'reset',
        },
      });
    } catch (e) {
      if (e instanceof ValidationError) setFields(e.fields);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader eyebrow="Account" title="Forgot your password?">
        <p className="card-meta">
          Enter your username, the recovery code you saved when you signed up, and a new password.
          Signed up with Google? Then there is no password: sign in with Google again.
        </p>
      </PageHeader>
      <form
        className="section flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field id="username" label="Username" errors={fields.username}>
          <input
            id="username"
            required
            maxLength={30}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
        <Field
          id="recoveryCode"
          label="Recovery code"
          hint="like ABCD-EFGH-JKMN-PQRS"
          errors={fields.recoveryCode}
        >
          <input
            id="recoveryCode"
            required
            maxLength={64}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="font-mono"
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
          />
        </Field>
        <Field
          id="newPassword"
          label="New password"
          hint="At least 8 characters"
          errors={fields.newPassword}
        >
          <input
            id="newPassword"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </Field>

        {error && (
          <div role="alert" className="error">
            <p>{error}</p>
          </div>
        )}
        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Changing…' : 'Change password'}
          </button>
        </div>
      </form>
      <p className="card-meta">
        Remembered it? <Link to="/login">Log in</Link>
      </p>
    </main>
  );
}
