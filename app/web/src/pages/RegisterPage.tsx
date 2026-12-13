import { AuthForm } from '../components/AuthForm';
import { PageHeader } from '../components/ui/PageHeader';

export function RegisterPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader eyebrow="Account" title="Create an account">
        <p className="card-meta">
          A username and a password, nothing else. We don't ask for your email, so after sign-up you
          get a recovery code: it is the only way back in if you forget your password.
        </p>
      </PageHeader>
      <AuthForm mode="register" />
    </main>
  );
}
