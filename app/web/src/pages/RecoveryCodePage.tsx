import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { RecoveryCodeBox } from '../components/RecoveryCodeBox';
import { PageHeader } from '../components/ui/PageHeader';
import { nextPath } from '../lib/auth';

// Shown once right after sign-up, and again after a password reset (GM-57). We have no email, so
// this code is the ONLY way back into the account if the password is forgotten. The API sends it
// in one answer and keeps just a hash, so this page is the only chance to save it.
// The code arrives in router state (not the URL, not storage). You can't leave before ticking
// "I saved it", and leaving replaces this history entry, so Back doesn't show it again.
export function RecoveryCodePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);

  const state = location.state as {
    recoveryCode?: unknown;
    next?: unknown;
    reason?: unknown;
  } | null;
  const code = typeof state?.recoveryCode === 'string' ? state.recoveryCode : null;
  // Own-site paths only (same open-redirect rule as the login page); default /profile.
  const next = nextPath({ from: state?.next });
  const isReset = state?.reason === 'reset';

  // Opened directly, or the state was lost: there is no code to show (and none to recover).
  if (!code) return <Navigate to="/" replace />;

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader
        eyebrow="Account · save this"
        title={isReset ? 'Your new recovery code' : 'Your recovery code'}
      >
        <p className="card-meta">
          {isReset
            ? 'Your password is changed and the old recovery code no longer works. This is the new one.'
            : 'We don’t ask for your email, so this code is the only way back into your account if you forget your password.'}
        </p>
      </PageHeader>

      <div className="section">
        <RecoveryCodeBox code={code} />
        <p className="card-meta">
          Save it somewhere safe now (a password manager, or write it down). We show it only once
          and can’t show it again. You can make a new one later from your account page.
        </p>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I
          saved my recovery code
        </label>
        <div className="form-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={!saved}
            onClick={() => navigate(next, { replace: true })}
          >
            Continue
          </button>
        </div>
      </div>
    </main>
  );
}
